# Smart #1 / #3 / #5

Voitures électriques Smart #1, #3, #5 : batterie, autonomie et charge

## Installation

1. Dans Gladys, ouvrez **Intégrations**, puis la boutique des intégrations externes.
2. Cherchez **Smart #1 / #3 / #5** et cliquez sur **Installer**.
3. Attendez le démarrage du conteneur : l'intégration apparaît dans la liste.

## Configuration

Ouvrez l'onglet **Configuration** et saisissez l'e-mail et le mot de passe de votre compte **Hello Smart** (Europe). Enregistrez, puis utilisez **Tester la connexion** : l'intégration liste les véhicules du compte.

- **Intervalle de rafraîchissement** : fréquence de lecture d'un véhicule (5 minutes minimum, le cloud Smart limite les requêtes fréquentes).
- **Seuil de batterie faible** : niveau (%) sous lequel se déclenche _Batterie faible_.

Les identifiants ne sont envoyés qu'au cloud Smart et ne sont jamais écrits dans les logs.

## Utilisation

Lancez une recherche d'appareils : chaque véhicule du compte apparaît comme un appareil (identifié par son VIN) avec le **niveau de batterie**, l'**autonomie**, les états **en charge** et **branché**, et la **puissance de charge**. Les valeurs viennent du cloud Smart : la voiture n'est pas jointe directement, l'intégration a donc besoin d'Internet. Elles s'utilisent dans les tableaux de bord, les scènes et les graphiques d'historique.

### Scènes et tableaux de bord

**Déclencheurs** : _Charge démarrée_, _Charge terminée_ et _Batterie faible_, avec les variables nom du véhicule, niveau de batterie et autonomie.

**Action** : _Actualiser un véhicule_ lit la voiture maintenant et renvoie le niveau de batterie, l'autonomie et l'état de charge.

**Widget** : _État du véhicule_ affiche la batterie, l'autonomie et l'état de charge du véhicule choisi dans ses réglages, avec un bouton d'actualisation.

## Limites

Cette première version est en lecture seule : elle n'envoie aucune commande à la voiture (climatisation, verrouillage, démarrage de charge). Elle s'appuie sur l'API cloud non officielle de Smart, utilisée par l'intégration Home Assistant [SmartHashtag](https://github.com/DasBasti/SmartHashtag), qui peut changer sans préavis. Un mot de passe erroné n'est pas réessayé automatiquement, pour ne pas verrouiller votre compte.

## Aide

Une question ou un problème ? Demandez sur le [forum de la communauté Gladys](https://community.gladysassistant.com) ou ouvrez une issue sur le [dépôt GitHub](https://github.com/gboulvin/gladys-smart-1-3-5/issues).
