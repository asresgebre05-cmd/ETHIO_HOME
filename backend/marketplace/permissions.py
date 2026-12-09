from rest_framework.permissions import BasePermission, SAFE_METHODS


class IsModerator(BasePermission):
    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and (request.user.is_staff or request.user.role in {"moderator", "admin"})
        )


class IsOwnerOrModerator(BasePermission):
    def has_object_permission(self, request, view, obj):
        owner_id = getattr(obj, "owner_id", getattr(obj, "user_id", None))
        return bool(
            request.user.is_authenticated
            and (request.user.is_staff or request.user.role in {"moderator", "admin"} or owner_id == request.user.id)
        )


class IsPropertyOwnerOrModerator(BasePermission):
    def has_object_permission(self, request, view, obj):
        property_obj = getattr(obj, "property", obj)
        return bool(
            request.user.is_authenticated
            and (
                request.user.is_staff
                or request.user.role in {"moderator", "admin"}
                or property_obj.owner_id == request.user.id
            )
        )
