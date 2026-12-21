import sys
from datetime import date, timedelta
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from fastapi.testclient import TestClient
from app.main import app
from app.repository import MemoryRepository, set_repository, JsonRepository


def register(client, email, role):
    response = client.post('/api/v1/auth/register', json={
        'name': 'Test ' + role.title(), 'email': email, 'phone': '+923001234567',
        'password': 'AgriShare!2026', 'role': role, 'city': 'Mardan'
    })
    assert response.status_code == 201, response.text
    result = response.json()
    return result['user'], {'Authorization': f"Bearer {result['accessToken']}"}


def test_full_marketplace_workflow_and_access_controls(tmp_path):
    set_repository(MemoryRepository())
    client = TestClient(app)
    owner, owner_auth = register(client, 'owner@example.pk', 'owner')
    farmer, farmer_auth = register(client, 'farmer@example.pk', 'farmer')
    assert 'passwordHash' not in farmer
    start = date.today() + timedelta(days=8)
    end = start + timedelta(days=1)
    listing = client.post('/api/v1/equipment', headers=owner_auth, json={
        'name': 'Massey Ferguson 385', 'category': 'Tractors', 'description': 'Reliable field tractor available for seasonal work.',
        'city': 'Mardan', 'dailyPricePkr': 12000, 'availableFrom': start.isoformat(), 'availableTo': (end + timedelta(days=20)).isoformat(),
        'imageUrls': [], 'specifications': {'Power': '85 HP'}
    })
    assert listing.status_code == 201, listing.text
    equipment = listing.json()['item']
    assert client.get('/api/v1/equipment', params={'q': 'Massey', 'city': 'Mardan'}).json()['items'][0]['id'] == equipment['id']
    assert client.patch(f"/api/v1/equipment/{equipment['id']}", headers=farmer_auth, json={'name': 'Hijack'}).status_code == 403
    booking_result = client.post('/api/v1/bookings', headers=farmer_auth, json={'equipmentId': equipment['id'], 'startDate': start.isoformat(), 'endDate': end.isoformat(), 'note': 'Please confirm collection.'})
    assert booking_result.status_code == 201, booking_result.text
    booking = booking_result.json()['booking']
    assert booking['totalPkr'] == 24000 and booking['status'] == 'pending'
    assert client.post('/api/v1/bookings', headers=farmer_auth, json={'equipmentId': equipment['id'], 'startDate': start.isoformat(), 'endDate': end.isoformat()}).status_code == 409
    assert client.patch(f"/api/v1/bookings/{booking['id']}/status", headers=farmer_auth, json={'action': 'approve'}).status_code == 403
    assert client.patch(f"/api/v1/bookings/{booking['id']}/status", headers=owner_auth, json={'action': 'approve'}).status_code == 200
    second = client.post('/api/v1/bookings', headers=register(client, 'farmer2@example.pk', 'farmer')[1], json={'equipmentId': equipment['id'], 'startDate': start.isoformat(), 'endDate': end.isoformat()})
    assert second.status_code == 409
    fail = client.post(f"/api/v1/bookings/{booking['id']}/payments", headers=farmer_auth, json={'method':'easypaisa','idempotencyKey':'idempotency-failed-0001','demoOutcome':'failed'})
    assert fail.status_code == 201 and fail.json()['payment']['status'] == 'failed'
    duplicate = client.post(f"/api/v1/bookings/{booking['id']}/payments", headers=farmer_auth, json={'method':'easypaisa','idempotencyKey':'idempotency-failed-0001','demoOutcome':'success'})
    assert duplicate.json()['payment']['status'] == 'failed'
    success = client.post(f"/api/v1/bookings/{booking['id']}/payments", headers=farmer_auth, json={'method':'jazzcash','idempotencyKey':'idempotency-success-0001'})
    assert success.json()['payment']['status'] == 'paid'
    assert success.json()['booking']['status'] == 'confirmed'
    assert client.patch(f"/api/v1/bookings/{booking['id']}/status", headers=owner_auth, json={'action':'start'}).status_code == 200
    assert client.patch(f"/api/v1/bookings/{booking['id']}/status", headers=owner_auth, json={'action':'complete'}).status_code == 200
    review = client.post(f"/api/v1/bookings/{booking['id']}/review", headers=farmer_auth, json={'rating':5,'text':'Reliable tractor, owner was helpful.'})
    assert review.status_code == 201 and review.json()['ratingAverage'] == 5
    assert client.post(f"/api/v1/bookings/{booking['id']}/review", headers=farmer_auth, json={'rating':5,'text':'Duplicate review.'}).status_code == 409

    conversation = client.post('/api/v1/conversations', headers=farmer_auth, json={'equipmentId':equipment['id']}).json()['conversation']
    with client.websocket_connect(f"/api/v1/ws/chat?conversationId={conversation['id']}&token={farmer_auth['Authorization'].split()[1]}") as websocket:
        websocket.send_json({'text':'Can I collect the tractor?'})
        event = websocket.receive_json()
        assert event['type'] == 'message' and event['message']['senderId'] == farmer['id']
    message_list = client.get(f"/api/v1/conversations/{conversation['id']}/messages", headers=owner_auth)
    assert len(message_list.json()['items']) == 1
    assert client.get(f"/api/v1/conversations/{conversation['id']}/messages", headers=register(client,'intruder@example.pk','farmer')[1]).status_code == 403
    assert client.get('/api/v1/notifications', headers=farmer_auth).json()['unreadCount'] > 0
    changed = client.post('/api/v1/auth/password', headers=farmer_auth, json={'currentPassword':'AgriShare!2026','newPassword':'BetterAgriShare!2027'})
    assert changed.status_code == 200
    assert client.get('/api/v1/auth/me', headers=farmer_auth).status_code == 401
    assert client.get('/api/v1/auth/me', headers={'Authorization':f"Bearer {changed.json()['accessToken']}"}).status_code == 200
    assert client.post('/api/v1/auth/login', json={'email':'farmer@example.pk','password':'AgriShare!2026'}).status_code == 401
    assert client.post('/api/v1/auth/login', json={'email':'farmer@example.pk','password':'BetterAgriShare!2027'}).status_code == 200


def test_cash_pickup_and_repository_persistence(tmp_path):
    repository = MemoryRepository(); set_repository(repository); client = TestClient(app)
    owner, owner_auth = register(client, 'cash-owner@example.pk', 'owner')
    farmer, farmer_auth = register(client, 'cash-farmer@example.pk', 'farmer')
    start = date.today() + timedelta(days=12)
    equipment = client.post('/api/v1/equipment', headers=owner_auth, json={'name':'Water Pump','category':'Water Pumps','description':'Reliable diesel irrigation pump for fields.','city':'Mardan','dailyPricePkr':3000}).json()['item']
    booking = client.post('/api/v1/bookings', headers=farmer_auth, json={'equipmentId':equipment['id'],'startDate':start.isoformat(),'endDate':start.isoformat()}).json()['booking']
    client.patch(f"/api/v1/bookings/{booking['id']}/status", headers=owner_auth, json={'action':'approve'})
    cash = client.post(f"/api/v1/bookings/{booking['id']}/payments", headers=farmer_auth, json={'method':'cash_on_pickup','idempotencyKey':'cash-on-pickup-0001'}).json()['payment']
    assert cash['status'] == 'pending_cash'
    assert client.post(f"/api/v1/payments/{cash['paymentId']}/cash-received", headers=farmer_auth).status_code == 403
    paid = client.post(f"/api/v1/payments/{cash['paymentId']}/cash-received", headers=owner_auth)
    assert paid.status_code == 200 and paid.json()['payment']['status'] == 'paid'
    file_path = tmp_path / 'agrishare.json'; disk = JsonRepository(str(file_path)); disk.put('users', 'persisted', {'id':'persisted','name':'Stored'})
    assert JsonRepository(str(file_path)).get('users', 'persisted')['name'] == 'Stored'


def test_farmer_needs_post_list_respond_delete():
    set_repository(MemoryRepository()); client = TestClient(app)
    farmer, farmer_auth = register(client, 'need-farmer@example.pk', 'farmer')
    owner, owner_auth = register(client, 'need-owner@example.pk', 'owner')
    assert client.post('/api/v1/needs', json={'title':'Need tractor','itemNeeded':'MF 385','city':'Mardan','description':'Need tractor for ploughing 10 acres.'}).status_code == 401
    created = client.post('/api/v1/needs', headers=farmer_auth, json={'title':'Need tractor for ploughing','itemNeeded':'Massey Ferguson 385 Tractor','city':'Katlang','description':'Need tractor for ploughing 10 acres this week.','durationDays':3,'budgetPkr':30000})
    assert created.status_code == 201, created.text
    need = created.json()['item']
    assert client.get('/api/v1/needs', params={'city':'Katlang'}).json()['items'][0]['id'] == need['id']
    assert client.get('/api/v1/needs', params={'city':'Buner'}).json()['items'] == []
    assert client.post(f"/api/v1/needs/{need['id']}/responses", headers=farmer_auth, json={'message':'Mine'}).status_code == 403
    responded = client.post(f"/api/v1/needs/{need['id']}/responses", headers=owner_auth, json={'message':'I can provide MF385 with operator.','offeredPricePkr':28000})
    assert responded.status_code == 201 and len(responded.json()['item']['responses']) == 1
    assert client.delete(f"/api/v1/needs/{need['id']}", headers=owner_auth).status_code == 403
    assert client.delete(f"/api/v1/needs/{need['id']}", headers=farmer_auth).status_code == 204
    assert client.get('/api/v1/needs').json()['items'] == []
