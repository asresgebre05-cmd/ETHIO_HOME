from django.db.models.signals import post_save
from django.dispatch import receiver

from .models import FraudReport, Notification, ViewingRequest


@receiver(post_save, sender=ViewingRequest)
def notify_property_owner(sender, instance, created, **kwargs):
    if created:
        Notification.objects.create(
            recipient=instance.property.owner,
            title="New viewing request",
            message=f"A viewing was requested for {instance.property.title}.",
        )


@receiver(post_save, sender=FraudReport)
def notify_moderators(sender, instance, created, **kwargs):
    if created:
        from .models import User

        moderators = User.objects.filter(is_staff=True) | User.objects.filter(role__in=["moderator", "admin"])
        Notification.objects.bulk_create(
            [Notification(recipient=user, title="Property report received", message=f"A report was filed for {instance.property.title}.")
             for user in moderators.distinct()]
        )
