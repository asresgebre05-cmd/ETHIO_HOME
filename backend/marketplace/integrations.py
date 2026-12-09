from abc import ABC, abstractmethod


class ProviderNotConfigured(RuntimeError):
    """Raised when a provider requires credentials or an adapter not installed here."""


class EmailProvider(ABC):
    @abstractmethod
    def send(self, recipient: str, subject: str, message: str) -> None:
        raise NotImplementedError


class SMSProvider(ABC):
    @abstractmethod
    def send(self, phone_number: str, message: str) -> None:
        raise NotImplementedError


class PushProvider(ABC):
    @abstractmethod
    def send(self, device_token: str, title: str, message: str) -> None:
        raise NotImplementedError


class PaymentProvider(ABC):
    @abstractmethod
    def create_checkout(self, reference: str, amount_etb: str, return_url: str) -> str:
        raise NotImplementedError


class UnconfiguredPaymentProvider(PaymentProvider):
    def create_checkout(self, reference: str, amount_etb: str, return_url: str) -> str:
        raise ProviderNotConfigured(
            "No payment provider is configured. Set up a supported provider adapter and credentials."
        )
