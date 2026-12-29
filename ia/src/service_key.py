"""Clé de service : seule l'API ASP.NET a le droit d'appeler ce service.

Réglage (variable d'environnement, jamais dans le code ni dans Git) :
    AI_API_KEY   clé partagée avec l'API, qui l'envoie dans l'en-tête « X-Api-Key »
"""
import hmac
import os


class AuthError(Exception):
    """Clé absente, fausse, ou serveur mal configuré."""


def check_service_key(provided: str | None, expected: str | None = None) -> None:
    expected = expected if expected is not None else os.getenv("AI_API_KEY", "")
    if not expected:
        raise AuthError("AI_API_KEY n'est pas configurée sur le serveur")
    if not provided:
        raise AuthError("en-tête X-Api-Key manquant")
    # comparaison en temps constant : ne révèle pas la clé par le temps de réponse
    if not hmac.compare_digest(provided.encode("utf-8"), expected.encode("utf-8")):
        raise AuthError("clé de service invalide")
