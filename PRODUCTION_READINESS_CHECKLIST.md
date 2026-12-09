# Production readiness checklist

- [ ] Replace all example credentials with unique, generated secrets; protect the `.env`.
- [ ] Provision and test PostgreSQL, encrypted backups and restore drills.
- [ ] Configure TLS, DNS, production hosts, CORS allow-list and secure proxy headers.
- [ ] Add monitoring, alerting, log rotation, request tracing and incident response.
- [ ] Configure email/SMS/push adapters and verified sender/phone credentials.
- [ ] Select and integrate a payment provider; validate Ethiopian payment compliance and reconciliation.
- [ ] Add private malware scanning, retention/consent process and access audit for identity documents.
- [ ] Run Flutter analysis/tests and build/sign Android artifacts on a provisioned CI runner.
- [ ] Complete external security review, privacy review, accessibility check and Amharic editorial review.
- [ ] Set up dependency scanning and regular security updates; review npm audit findings.
- [ ] Load-test API/image delivery and configure rate limits, resource limits and database connection pools.
- [ ] Verify map tile provider usage policy and production attribution requirements.

This project is not production-ready until applicable items are completed.
