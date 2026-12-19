# AgriShare API contract

These versioned FastAPI routes are implemented in `backend/app/routers/` and consumed by the React service adapter when `VITE_API_BASE_URL` is configured. If the variable is unset, the app uses the original Phase 1 demo adapter. Base URL example: `http://localhost:8000/api/v1`.

## Conventions

- JSON request and response bodies; UTF-8; dates use `YYYY-MM-DD`; timestamps use UTC ISO 8601.
- Rental start and end dates are inclusive. `days` is calculated by the server and `totalPkr = dailyPricePkr * days`.
- IDs are opaque strings. Clients must not choose ownership, payment or workflow state by trusting a request body; the server derives actor identity from the access token.
- Paginated list response: `{ "items": [], "nextCursor": null }`. The current bounded-dataset adapter uses an integer offset cursor; a production-scale implementation should use opaque key-based cursors.
- Error response: `{ "error": { "code": "VALIDATION_ERROR", "message": "Readable explanation", "fields": { "pricePkr": "Must be greater than zero." }, "requestId": "..." } }`.
- Use 400 for malformed input, 401 for unauthenticated, 403 for ownership/role failure, 404 for missing records, 409 for date/state conflicts, 422 for field validation, and 500 for unexpected errors. Never return stack traces or secrets.
- Authenticated calls use `Authorization: Bearer <access-token>`. Refresh credentials should be secure, HttpOnly cookies in production.

## Data contracts

### User

```json
{
  "id": "usr_01J...",
  "name": "Amina Khan",
  "email": "amina@example.pk",
  "phone": "+923001234567",
  "role": "farmer",
  "city": "Mardan",
  "createdAt": "2026-12-19T08:30:00Z",
  "updatedAt": "2026-12-19T08:30:00Z"
}
```

Roles are `farmer` and `owner`. Password hashes, auth tokens and provider secrets are never part of a user response.

### Equipment

```json
{
  "id": "eqp_01J...",
  "ownerId": "usr_01J...",
  "name": "Massey Ferguson 385 Tractor",
  "category": "Tractors",
  "brand": "Massey Ferguson",
  "model": "385",
  "description": "Reliable tractor for field work.",
  "condition": "Good",
  "city": "Mardan",
  "dailyPricePkr": 12000,
  "availableFrom": "2027-01-01",
  "availableTo": "2027-03-31",
  "availabilityStatus": "available",
  "imageUrls": ["https://cdn.example.pk/equipment/eqp_01J/main.jpg"],
  "specifications": { "Power": "85 HP", "Drive": "2WD" },
  "ratingAverage": 4.8,
  "reviewCount": 12,
  "createdAt": "2026-12-19T08:30:00Z",
  "updatedAt": "2026-12-19T08:30:00Z"
}
```

### Booking

```json
{
  "id": "bkg_01J...",
  "equipmentId": "eqp_01J...",
  "ownerId": "usr_owner...",
  "farmerId": "usr_farmer...",
  "startDate": "2027-01-10",
  "endDate": "2027-01-12",
  "days": 3,
  "dailyPricePkr": 12000,
  "totalPkr": 36000,
  "status": "pending",
  "paymentStatus": "unpaid",
  "note": "Please confirm delivery.",
  "createdAt": "2026-12-19T08:30:00Z",
  "updatedAt": "2026-12-19T08:30:00Z"
}
```

Booking statuses: `pending`, `approved`, `rejected`, `cancelled`, `confirmed`, `in_progress`, `completed`. Payment statuses: `unpaid`, `failed`, `pending_cash`, `paid`. Keep them as separate fields.

### Payment, message, review and notification

```json
{ "id": "pay_01J...", "bookingId": "bkg_01J...", "method": "easypaisa", "amountPkr": 36000, "status": "paid", "providerReference": "...", "createdAt": "2026-12-19T08:30:00Z" }
{ "id": "msg_01J...", "conversationId": "cnv_01J...", "senderId": "usr_01J...", "text": "Is delivery available?", "createdAt": "2026-12-19T08:30:00Z" }
{ "id": "rev_01J...", "bookingId": "bkg_01J...", "equipmentId": "eqp_01J...", "farmerId": "usr_01J...", "rating": 5, "text": "Reliable equipment.", "createdAt": "2026-12-19T08:30:00Z" }
{ "id": "ntf_01J...", "userId": "usr_01J...", "title": "Booking approved", "body": "Your request was approved.", "href": "/farmer/bookings", "readAt": null, "createdAt": "2026-12-19T08:30:00Z" }
```

Payment methods: `easypaisa`, `jazzcash`, `cash_on_pickup`. Production provider credentials and callbacks remain server-side. Never accept or store wallet PINs or OTPs in the frontend API.

## Endpoint mapping by feature service

All routes below are relative to `/api/v1`.

### `authService`

| Method and path | Request | Response |
|---|---|---|
| `POST /auth/register` | `{ name, email, phone, password, role, city }` | `{ user, accessToken }` |
| `POST /auth/login` | `{ email, password }` | `{ user, accessToken }` |
| `POST /auth/refresh` | HttpOnly refresh cookie | `{ accessToken }` |
| `POST /auth/logout` | Empty | `204` |
| `GET /auth/session` | Access token | `{ user }` |

### `userService`

| Method and path | Request | Response |
|---|---|---|
| `GET /auth/me` | Access token | `{ user }` |
| `PATCH /auth/me` | `{ name, phone, city }` (email changes use a verified flow) | `{ user }` |
| `POST /auth/password` | `{ currentPassword, newPassword }` | `{ message }` |

### `equipmentService`

| Method and path | Request | Response |
|---|---|---|
| `GET /equipment` | Optional `q`, `category`, `city`, `minPricePkr`, `maxPricePkr`, `startDate`, `endDate`, `sort`, `limit`, `cursor` | Paginated `Equipment[]` |
| `POST /equipment` | Equipment fields except id, ownerId and ratings; images supplied as uploaded asset URLs | `{ item }` (201) |
| `GET /equipment/{equipmentId}` | None | `{ item }` |
| `PATCH /equipment/{equipmentId}` | Owner-editable fields | `{ item }` |
| `DELETE /equipment/{equipmentId}` | None | `204`; 409 if active rentals exist |
| `GET /users/me/favorites` | Pagination | Paginated `{ equipmentId, createdAt }[]` |
| `PUT /users/me/favorites/{equipmentId}` | Empty | `{ equipmentId, saved: true }` |
| `DELETE /users/me/favorites/{equipmentId}` | Empty | `204` |

### `bookingService`

| Method and path | Request | Response |
|---|---|---|
| `POST /bookings` | `{ equipmentId, startDate, endDate, note }` | `{ booking }` (201); 409 on overlap |
| `GET /bookings` | Owner/farmer scope derived from token; optional `status`, pagination | Paginated `Booking[]` |
| `GET /bookings/{bookingId}` | None | `{ booking }` |
| `PATCH /bookings/{bookingId}/status` | `{ action: "approve" | "reject" | "cancel" | "start" | "complete" }` | `{ booking }`; 409 for invalid transition/overlap |

The server recalculates price from the equipment record at request time, validates dates and ownership, and prevents two active rentals for the same equipment and overlapping dates.

### `paymentService`

| Method and path | Request | Response |
|---|---|---|
| `POST /bookings/{bookingId}/payments` | `{ method: "easypaisa" | "jazzcash" | "cash_on_pickup", idempotencyKey, demoOutcome?: "success" | "failed" }` | `{ payment, booking }` (201). `demoOutcome` is simulation-only. |
| `GET /payments` | Current user's payments, optional pagination | Paginated `Payment[]` |
| `POST /payments/{paymentId}/cash-received` | Empty; owner role | `{ payment, booking }` |

Use an idempotency key to prevent duplicate charges. Verify provider callbacks server-side and update booking payment status transactionally. Cash receipt can only be recorded by the booking's owner.

### `chatService`

| Method and path | Request | Response |
|---|---|---|
| `GET /conversations` | Current participant, pagination | Paginated conversation summaries |
| `POST /conversations` | `{ equipmentId, participantId }` | `{ conversation }` (201 or existing) |
| `GET /conversations/{conversationId}/messages` | `cursor`, `limit` | Paginated `Message[]` |
| `POST /conversations/{conversationId}/messages` | `{ text }` | `{ message }` (201) |
| `PATCH /conversations/{conversationId}/read` | Empty | `204` |

The WebSocket is `wss://.../api/v1/ws/chat?conversationId=...&token=...`; it validates the access JWT during upgrade and verifies conversation membership. It exchanges `{ "type": "message", "message": Message }`. Keep the REST message endpoints as history/recovery.

### `reviewService`

| Method and path | Request | Response |
|---|---|---|
| `GET /equipment/{equipmentId}/reviews` | Pagination | Paginated `Review[]` plus rating summary |
| `POST /bookings/{bookingId}/review` | `{ rating: 1..5, text }` | `{ review, ratingAverage, reviewCount }` (201); one review per completed rental |

### `notificationService`

| Method and path | Request | Response |
|---|---|---|
| `GET /notifications` | Optional `unreadOnly`, pagination | Paginated `Notification[]` |
| `PATCH /notifications/{notificationId}` | `{ read: true }` | `{ notification }` |
| `POST /notifications/read-all` | Empty | `{ updatedCount }` |

## DynamoDB table key design

The implementation uses ten entity tables with an opaque string `id` partition key and purpose-specific GSIs created by `backend/scripts/init_dynamodb.py`. The current Boto3 repository still uses bounded scans for some list/search operations; the indexes below are the next query optimization. Do not represent scans as full-text search.

| Entity | PK | SK | Notes |
|---|---|---|---|
| User profile | `id=userId`; GSI `EmailIndex(email)` | Conditional email reservation record in the users table; password hashes only. |
| Equipment | `id=equipmentId`; GSI `OwnerCreatedIndex(ownerId, createdAt)` and `LocationCategoryIndex(city, category)` | Search filters remain bounded scans in current runtime. |
| Booking | `id=bookingId`; GSI `OwnerCreatedIndex`, `FarmerCreatedIndex`, `EquipmentStartIndex` | API enforces user ownership. |
| Reservation | `id=equipmentId#YYYY-MM-DD`; GSI `EquipmentDateIndex(equipmentId,date)` | Conditional write claims each inclusive rental day; partial claims are rolled back on a conflict. |
| Favorite | `id=userId#equipmentId`; GSI `UserCreatedIndex(userId,createdAt)` | Idempotent save and delete. |
| Conversation | `id=conversationId`; `ParticipantAIndex` and `ParticipantBIndex` | Participant list verifies permissions after lookup. |
| Message | `id=messageId`; GSI `ConversationCreatedIndex(conversationId,createdAt)` | Persistent ordered history; one-process WebSocket fan-out. |
| Payment | `id=userId#idempotencyKey`; GSI `BookingCreatedIndex(bookingId,createdAt)` | DynamoDB transaction conditions payment insert and approved-booking update. |
| Review | `id=reviewId`; `EquipmentCreatedIndex` and `FarmerBookingIndex` | Conditional transaction updates review + rating summary; bounded list uniqueness check. |
| Notification | `id=notificationId`; GSI `UserCreatedIndex(userId,createdAt)` | Recipient check on mark-read. |

Overlap prevention should use a transaction/locking strategy or an availability reservation record; a simple eventually consistent GSI query alone is insufficient to guarantee no double booking. Validate authorization and state transitions in FastAPI even while retaining frontend guards for usability.
