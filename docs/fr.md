# Solvis

Lit votre **chauffage Solvis** (SolvisMax, SolvisBen avec la régulation **SolvisControl 2**) en local, sans aucun
cloud : températures du ballon, de l'eau chaude, du solaire, extérieure et de départ, sondes d'ambiance, débits d'eau
chaude et solaire, état des pompes, vannes mélangeuses et brûleur (sorties A1 à A14), heures et démarrages du brûleur,
production et puissance solaires. Gladys lit la page de mesures `sc2_val.xml` de l'interface web de la régulation
(SolvisRemote), celle qu'utilise sa propre page web. **Lecture seule** : rien n'est jamais modifié sur le chauffage.

> **Développée sans le matériel : vos retours sont les bienvenus.** L'intégration a été testée sur une vraie trame de
> mesures d'une SolvisMax (publiée par le projet sc2xmlreader), servie par un serveur de test avec la même
> authentification Digest, pas sur une régulation. Si une valeur est fausse ou manque chez vous, ouvrez une issue sur
> GitHub.
>
> Cette intégration n'est pas affiliée à Solvis.

## Prérequis

- Un chauffage Solvis avec la régulation **SolvisControl 2** et son accès web : le boîtier **SolvisRemote**, ou le port
  réseau de la régulation. Si vous pouvez ouvrir sa page dans un navigateur (elle demande un nom d'utilisateur et un
  mot de passe), Gladys peut la lire.
- Son **nom d'utilisateur et son mot de passe** (`solvis` / `solvis` en sortie d'usine : changez-les).
- Gladys **5.1** ou plus récent, sur le même réseau local.

La **SolvisControl 3** est lue en Modbus par d'autres outils ; on ne sait pas si elle sert encore `sc2_val.xml` :
essayez **Tester la connexion**.

## Configuration

1. Installez l'intégration (Intégrations → Installer depuis GitHub, adresse `https://github.com/guim31/gladys-solvis`).
2. Renseignez l'**adresse** de la SolvisRemote (adresse IP ou nom ; une adresse `http://…` collée fonctionne aussi), le
   **port** (80 sauf si vous l'avez changé), le **nom d'utilisateur** et le **mot de passe**.
3. Choisissez l'**intervalle de rafraîchissement** (1 minute par défaut, jusqu'à 60), les **mesures à importer** et la
   **langue des noms**.
4. Cliquez sur **Tester la connexion** : elle donne le nombre de sondes branchées et la température extérieure.
5. Ouvrez l'onglet **Découverte** et ajoutez la régulation.

Les mesures portent le **code de la borne de la régulation** (S1, A12…) et son rôle habituel sur une SolvisMax. Le
rôle d'une borne dépend du câblage et de la configuration faits par votre installateur : vérifiez le schéma de
câblage, et renommez les fonctionnalités dans Gladys si besoin. **Lister les sondes branchées** affiche chaque sonde de
température qui lit, avec sa valeur.

Une sonde de température cochée mais non branchée (la régulation indique 250 °C, ou exactement 0 °C pour une sonde
d'ambiance) est ignorée à la découverte. Si vous la branchez plus tard, l'onglet Découverte propose de mettre à jour
l'appareil.

## Appareils

Un appareil, **SolvisMax** (ou **Solvis** pour un autre type d'installation), avec une fonctionnalité par mesure
importée :

| Code     | Rôle habituel (SolvisMax)                    | Fonctionnalité Gladys               | Par défaut |
| -------- | -------------------------------------------- | ----------------------------------- | ---------- |
| S1       | Ballon haut                                  | Température (°C)                    | oui        |
| S2       | Eau chaude                                   | Température (°C)                    | oui        |
| S3       | Ballon référence                             | Température (°C)                    | oui        |
| S4       | Ballon chauffage haut                        | Température (°C)                    | oui        |
| S5, S6   | Départ solaire, retour solaire               | Température (°C)                    | non        |
| S8       | Capteur solaire                              | Température (°C)                    | oui        |
| S9       | Ballon chauffage bas                         | Température (°C)                    | oui        |
| S10      | Extérieur                                    | Température (°C)                    | oui        |
| S11      | Bouclage                                     | Température (°C)                    | oui        |
| S12, S13 | Départ des circuits de chauffage 1 et 2      | Température (°C)                    | oui        |
| S14      | Chaudière                                    | Température (°C)                    | oui        |
| S15, S16 | Selon l'installation                         | Température (°C)                    | non        |
| RF1…RF3  | Sondes d'ambiance des circuits 1 à 3         | Température (°C)                    | oui        |
| S17      | Débit solaire                                | Débit d'eau (m³/h)                  | oui        |
| S18      | Débit d'eau chaude                           | Débit d'eau (m³/h)                  | oui        |
| A1       | Pompe solaire                                | Marche / arrêt                      | oui        |
| A2       | Pompe eau chaude                             | Marche / arrêt                      | oui        |
| A3, A4   | Pompes des circuits de chauffage 1 et 2      | Marche / arrêt                      | oui        |
| A5       | Pompe de bouclage                            | Marche / arrêt                      | oui        |
| A6, A7   | Selon l'installation                         | Marche / arrêt                      | non        |
| A8…A11   | Vannes des circuits 1 et 2 (ouverture/ferm.) | Marche / arrêt                      | non        |
| A12      | Brûleur                                      | Marche / arrêt                      | oui        |
| A13, A14 | Selon l'installation                         | Marche / arrêt                      | non        |
| Z1       | Heures brûleur                               | Durée (h)                           | oui        |
| Z2, Z3   | Démarrages brûleur, démarrages allure 2      | Compteur                            | Z2         |
| Z4       | Heures pompe solaire                         | Durée (h)                           | non        |
| SE       | Production solaire                           | Index de production d'énergie (kWh) | oui        |
| SL       | Puissance solaire                            | Puissance de production (kW)        | oui        |

Les débits sont convertis en m³/h, seule unité de débit de Gladys : 12 l/min s'affichent 0,72 m³/h. Une sortie est « en
marche » dès que la régulation la commande (A1 et A2 portent une vitesse de pompe : toute vitesse au-dessus de 0 est en
marche). S7 (pression solaire ou température selon l'installation) n'est pas proposée.

L'intégration lit elle-même la régulation à l'intervalle choisi et n'envoie à Gladys que les valeurs qui ont changé
(et une valeur inchangée toutes les 6 heures, pour que Gladys n'affiche jamais « pas de valeur récente »).

## Widget

**Régulation Solvis** : températures ballon haut, eau chaude, extérieure et départ circuit 1 (en direct), et une liste
d'état : liaison avec la régulation, brûleur, pompe solaire, puissance solaire, heures brûleur. Seules les mesures
importées apparaissent. Un réglage masque la liste d'état.

## Déclencheurs et actions de scène

- **Régulation injoignable** : deux lectures de suite ont échoué (pas de réponse, ou identifiant refusé).
- **Régulation à nouveau lisible** : elle répond de nouveau ; variable `down_minutes`, la durée de la coupure.
- **Sonde en défaut** : une sonde de température importée ne lit plus rien (250 °C, « non branchée »), câble ou sonde
  coupé ; filtre sur une sonde, variable `sensor`, son code. Il se déclenche une fois, jusqu'à ce que la sonde lise de
  nouveau.
- **Lire une mesure Solvis** (action) : lit maintenant une mesure, importée ou non, et passe `value` et `unit` (dans
  l'unité de la régulation : °C, l/min, l/h, %, h, kWh, kW) aux actions suivantes.

## Exemples de scènes

- Me prévenir quand la sonde du capteur solaire tombe : déclencheur **Sonde en défaut**, sonde S8, action « Envoyer un
  message ».
- Quand le haut du ballon descend sous 45 °C le soir (déclencheur « Valeur d'un appareil » sur S1), envoyer un message.
- Chaque soir, lire **SE** avec **Lire une mesure Solvis** et m'envoyer la production solaire.

## Dépannage

- **« La régulation Solvis ne répond pas »** : adresse ou port faux, SolvisRemote éteinte ou sur un autre réseau.
- **« La régulation Solvis refuse le nom d'utilisateur ou le mot de passe »** : vérifiez-les dans un navigateur à la
  même adresse.
- **« Cette adresse répond, mais pas comme une régulation SolvisControl »** : l'adresse est celle d'un autre appareil,
  ou la régulation ne sert pas `sc2_val.xml` (SolvisControl 3 ?).
- **Une température manque** : la sonde lisait 250 °C à la découverte (non branchée). Vérifiez avec **Lister les
  sondes branchées**.
- **Un nom ne correspond pas à votre installation** : renommez la fonctionnalité dans Gladys ; le code (S1, A12…) reste
  la référence.
- Les journaux de l'intégration disent quand la régulation cesse de répondre, une fois, et quand elle répond de
  nouveau.

## Limites

- Une régulation par intégration, en lecture seule : aucune consigne, aucun mode ni bouton ne se change depuis Gladys.
- Le rôle d'une borne dépend de la configuration de votre chauffage : les noms sont ceux d'une SolvisMax habituelle
  avec solaire et station d'eau chaude.
- La structure de la trame vient de trois projets communautaires (cités dans le README) ; les compteurs du brûleur (Z1
  à Z4) et l'unité du débit d'eau chaude (S18) ne sont décrits que par certains d'entre eux.
- Sur une installation sans solaire ni station d'eau chaude, décochez S17, S18, A1, SE et SL : ils
  resteraient à 0.
- HTTP simple sur le réseau local : la régulation n'a pas de HTTPS.
- Développée sans le matériel : testée sur une vraie trame et un serveur de test, pas sur une régulation.
