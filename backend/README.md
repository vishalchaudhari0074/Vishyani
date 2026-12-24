# Cafora Backend (`com.cafora.backend`)

Java + Spring Boot 3.4 REST API layer for **Cafora** multi-franchise, multi-cafe QR commerce SaaS.

## Stack
- Java 17 bytecode (compatible with JDK 17, 21 LTS, and newer)
- Spring Boot `3.4.5` (Web, Security, OAuth2 Resource Server, Data JPA, Validation, Actuator)
- PostgreSQL (existing Supabase database, `ddl-auto: validate`)
- Springdoc OpenAPI / Swagger UI (`/swagger-ui.html`)

## Quick Start (Local)
```powershell
$env:JAVA_HOME = "C:\Program Files\Java\jdk-27.0.1.0.2" # or JDK 21 LTS path
mvn clean test
mvn spring-boot:run
```

## Implemented Endpoints (M1)
- `GET /actuator/health` — Public health check
- `GET /api/v1/auth/me` — Verified Supabase JWT → roles, memberships, feature flags & inherited branding (mirrors `get_my_auth_context()`)
- `GET /swagger-ui.html` — OpenAPI documentation

## Security Notes
- `spring.jpa.hibernate.ddl-auto` is locked to `validate` so the existing Supabase schema (`supabase/migrations/01–26`) is never overwritten.
- Zero `SUPABASE_SERVICE_ROLE_KEY` or database credentials are hardcoded or exposed to React.
- Every JWT signature, expiration, issuer, and audience is validated before PostgreSQL role/membership lookup.
