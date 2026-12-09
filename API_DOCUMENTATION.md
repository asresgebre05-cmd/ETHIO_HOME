# REST API

Base path: `/api/`. JSON is used unless a file upload is explicitly noted. Authentication uses `Authorization: Bearer <access-token>`. Access tokens expire after 15 minutes; refresh tokens expire after 7 days and rotate.

Interactive OpenAPI: `/api/docs/`; schema: `/api/schema/`.

| Endpoint | Methods | Access |
|---|---|---|
| `/auth/register/` | POST | Public; renter/buyer/owner/agent registration |
| `/auth/token/`, `/auth/token/refresh/` | POST | Public, throttled |
| `/profile/` | GET, PATCH | Authenticated; user-owned profile fields |
| `/properties/` | GET, POST | Public search; owner/agent create |
| `/properties/{id}/` | GET, PATCH, DELETE | Published public view; listing owner or moderator manages |
| `/properties/{id}/images/` | POST multipart | Listing owner/moderator; image is content-validated |
| `/properties/{id}/submit/` | POST | Listing owner |
| `/properties/{id}/moderate/` | POST | Moderator/admin role |
| `/locations/` | GET, POST | Public read; authenticated add |
| `/favorites/` | GET, POST, DELETE | Authenticated, own records |
| `/viewings/` | GET, POST, PATCH, DELETE | Authenticated; requester and listing owner scopes |
| `/reports/` | GET, POST | Authenticated; own reports; moderators see all |
| `/reports/{id}/review/` | POST | Moderator/admin role |
| `/notifications/` | GET, PATCH | Authenticated, own notifications |
| `/verifications/` | GET, POST multipart | Own requests; moderators can list all |
| `/verifications/{id}/document/` | GET | Moderator/admin role only |
| `/verifications/{id}/review/` | POST | Moderator/admin role |
| `/sync/` | POST | Authenticated property-draft envelope; idempotent client UUID |
| `/payments/checkout/` | POST | Authenticated; returns 503 until a provider is configured |

Property filters: `search`, `kind`, `listing_type`, `location__region`, `location__city`, `bedrooms`, `min_price`, `max_price`; ordering uses `ordering=price_etb` or `-created_at`. Results are paginated (20 per page). Property creation starts in `pending` moderation state.

Errors use standard DRF validation responses. The API does not expose a customer payment or messaging provider until a real adapter is configured.
