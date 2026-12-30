# EstateHub API Documentation

Base URL (Development): `http://localhost:5000/api`
Interactive Swagger UI: `http://localhost:5000/api/docs`

## Standard Response Conventions

### Success Response
```json
{
  "success": true,
  "message": "Operation completed successfully",
  "data": {}
}
```

### Error Response
```json
{
  "success": false,
  "message": "Validation failed",
  "errors": [{ "field": "email", "message": "Invalid email" }]
}
```

### Paginated Response
```json
{
  "success": true,
  "data": [],
  "pagination": { "page": 1, "limit": 10, "total": 0, "totalPages": 0 }
}
```

## Implemented Endpoints (PR 111)

- `GET /api/health` – returns `{ status: "UP", service: "EstateHub Backend", timestamp }`.
- `GET /api/ready` – checks PostgreSQL connectivity via Prisma (`200` when connected, `503` when unavailable without exposing connection strings).
- `GET /api/docs` & `GET /api/docs.json` – OpenAPI 3.0.3 specification.
