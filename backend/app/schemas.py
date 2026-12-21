from datetime import date
from typing import Literal
from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

Role = Literal["farmer", "owner"]

class RegisterIn(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    email: EmailStr
    phone: str = Field(min_length=7, max_length=30)
    password: str = Field(min_length=10, max_length=128)
    role: Role
    city: str = Field(min_length=2, max_length=100)

class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)

class ProfilePatch(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    phone: str = Field(min_length=7, max_length=30)
    city: str = Field(min_length=2, max_length=100)

class PasswordChange(BaseModel):
    currentPassword: str = Field(min_length=1, max_length=128)
    newPassword: str = Field(min_length=10, max_length=128)

class EquipmentIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    category: str = Field(min_length=2, max_length=60)
    brand: str = Field(default="", max_length=80)
    model: str = Field(default="", max_length=80)
    description: str = Field(min_length=10, max_length=3000)
    condition: str = Field(default="Good", max_length=40)
    city: str = Field(min_length=2, max_length=100)
    dailyPricePkr: int = Field(gt=0, le=10000000)
    availableFrom: date | None = None
    availableTo: date | None = None
    availabilityStatus: Literal["available", "unavailable"] = "available"
    imageUrls: list[str] = Field(default_factory=list, max_length=8)
    specifications: dict[str, str] = Field(default_factory=dict)

    @field_validator("availableTo")
    @classmethod
    def valid_range(cls, value, info):
        start = info.data.get("availableFrom")
        if value and start and value < start: raise ValueError("availableTo must be on or after availableFrom")
        return value

class EquipmentPatch(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=120)
    category: str | None = Field(default=None, min_length=2, max_length=60)
    brand: str | None = Field(default=None, max_length=80)
    model: str | None = Field(default=None, max_length=80)
    description: str | None = Field(default=None, min_length=10, max_length=3000)
    condition: str | None = Field(default=None, max_length=40)
    city: str | None = Field(default=None, min_length=2, max_length=100)
    dailyPricePkr: int | None = Field(default=None, gt=0, le=10000000)
    availableFrom: date | None = None
    availableTo: date | None = None
    availabilityStatus: Literal["available", "unavailable"] | None = None
    imageUrls: list[str] | None = Field(default=None, max_length=8)
    specifications: dict[str, str] | None = None

class BookingIn(BaseModel):
    equipmentId: str = Field(min_length=1, max_length=100)
    startDate: date
    endDate: date
    note: str = Field(default="", max_length=1000)

class StatusIn(BaseModel):
    action: Literal["approve", "reject", "cancel", "start", "complete"]

class PaymentIn(BaseModel):
    method: Literal["easypaisa", "jazzcash", "cash_on_pickup"]
    idempotencyKey: str = Field(min_length=12, max_length=100)
    demoOutcome: Literal["success", "failed"] = "success"

class ReviewIn(BaseModel):
    rating: int = Field(ge=1, le=5)
    text: str = Field(min_length=8, max_length=2000)

class ConversationIn(BaseModel):
    equipmentId: str = Field(min_length=1, max_length=100)
    participantId: str | None = Field(default=None, max_length=100)

class MessageIn(BaseModel):
    text: str = Field(min_length=1, max_length=2000)

class ReadIn(BaseModel):
    read: bool = True


class NeedIn(BaseModel):
    title: str = Field(min_length=3, max_length=140)
    itemNeeded: str = Field(min_length=2, max_length=120)
    city: Literal["Mardan", "Swabi", "Katlang", "Peshawar", "Buner"]
    description: str = Field(min_length=10, max_length=2000)
    neededFrom: date | None = None
    durationDays: int = Field(default=1, ge=1, le=365)
    budgetPkr: int | None = Field(default=None, gt=0, le=10000000)

class NeedResponseIn(BaseModel):
    message: str = Field(min_length=2, max_length=1000)
    offeredPricePkr: int | None = Field(default=None, gt=0, le=10000000)
