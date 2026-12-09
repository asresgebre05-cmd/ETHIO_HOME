import ipaddress

from .models import AuditLog


class AuditLoggingMixin:
    def finalize_response(self, request, response, *args, **kwargs):
        response = super().finalize_response(request, response, *args, **kwargs)
        if (
            request.method in {"POST", "PUT", "PATCH", "DELETE"}
            and response.status_code < 400
            and request.user.is_authenticated
        ):
            forwarded = request.META.get("HTTP_X_FORWARDED_FOR", "")
            address = forwarded.split(",", 1)[0].strip() if forwarded else request.META.get("REMOTE_ADDR")
            try:
                address = str(ipaddress.ip_address(address)) if address else None
            except ValueError:
                address = None
            AuditLog.objects.create(
                actor=request.user,
                action=request.method,
                target=request.path[:240],
                ip_address=address,
            )
        return response
