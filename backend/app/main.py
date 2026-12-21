import json
import logging
import time
import uuid
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.middleware.cors import CORSMiddleware
from .config import settings
from .routers import auth, equipment, bookings, commerce, chat, needs

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
logger = logging.getLogger("agrishare.api")
app = FastAPI(title=settings.app_name, version="1.0.0", description="AgriShare versioned marketplace API")
if settings.app_env == "production" and (len(settings.jwt_secret) < 32 or settings.jwt_secret.startswith("change-this")):
    raise RuntimeError("Production requires a unique JWT_SECRET of at least 32 characters")
app.add_middleware(CORSMiddleware, allow_origins=settings.origins, allow_credentials=True, allow_methods=["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"], allow_headers=["Authorization", "Content-Type", "Idempotency-Key"])

@app.middleware("http")
async def request_context(request: Request, call_next):
    request_id = request.headers.get("x-request-id", str(uuid.uuid4()))[:100]
    length = request.headers.get("content-length")
    if length and int(length) > 12 * 1024 * 1024:
        return JSONResponse(status_code=413, content={"error": {"code": "PAYLOAD_TOO_LARGE", "message": "Request exceeds 12 MB", "requestId": request_id}})
    started = time.monotonic()
    try:
        response = await call_next(request)
    except Exception:
        logger.exception("unhandled request error request_id=%s", request_id)
        response = JSONResponse(status_code=500, content={"error": {"code": "INTERNAL_ERROR", "message": "An internal error occurred", "requestId": request_id}})
    response.headers["X-Request-ID"] = request_id
    logger.info("method=%s path=%s status=%s duration_ms=%d request_id=%s", request.method, request.url.path, response.status_code, int((time.monotonic()-started)*1000), request_id)
    return response

@app.exception_handler(RequestValidationError)
async def validation_error(request: Request, exc: RequestValidationError):
    fields = {".".join(str(part) for part in err["loc"][1:]): err["msg"] for err in exc.errors()}
    return JSONResponse(status_code=422, content={"error": {"code": "VALIDATION_ERROR", "message": "Request validation failed", "fields": fields, "requestId": request.headers.get("x-request-id")}})

@app.exception_handler(Exception)
async def unexpected_error(request: Request, exc: Exception):
    logger.exception("unhandled error")
    return JSONResponse(status_code=500, content={"error": {"code": "INTERNAL_ERROR", "message": "An internal error occurred", "requestId": request.headers.get("x-request-id")}})

@app.get("/health", tags=["Health"])
def health(): return {"status": "ok", "service": "agrishare-api"}

for router in (auth.router, equipment.router, bookings.router, commerce.router, chat.router, needs.router):
    app.include_router(router, prefix="/api/v1")
