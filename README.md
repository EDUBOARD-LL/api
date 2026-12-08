# EDUBOARD API

Base URL locale : `http://localhost:4000/api`  
Santé : `GET http://localhost:4000/health`

Toutes les routes sauf `/auth/login`, `/auth/forgot-password` et `/health` exigent `Authorization: Bearer <token>`.
Les routes `/admin/*` exigent le rôle `ADMIN`.

## Authentification
| Méthode | Route | Description |
|---|---|---|
| POST | `/auth/login` | Connexion, retourne JWT et profil |
| GET | `/auth/me` | Utilisateur connecté |
| POST | `/auth/forgot-password` | Réponse générique de récupération (à connecter à un service e-mail) |
| POST | `/auth/change-password` | Changer le mot de passe |

## Étudiant
| Méthode | Route | Description |
|---|---|---|
| GET/PATCH | `/profile` | Consulter / modifier le nom du profil |
| GET | `/dashboard` | Statistiques, séances, annonces |
| GET | `/timetable?from=&to=` | Emploi du temps |
| GET | `/grades` | Notes publiées de l'étudiant |
| GET | `/announcements?category=` | Annonces publiées |
| GET | `/announcements/:id` | Détail annonce |
| GET | `/resources?search=&type=` | Bibliothèque |
| GET | `/resources/:id` | Détail ressource |
| GET | `/notifications` | Notifications personnelles |
| PATCH | `/notifications/:id/read` | Marquer une notification comme lue |
| PATCH | `/notifications/read-all` | Tout marquer comme lu |

## Administration (rôle ADMIN)
| Méthode | Route | Description |
|---|---|---|
| GET | `/admin/dashboard` | Statistiques |
| GET | `/admin/students?search=` | Rechercher les étudiants |
| POST | `/admin/students` | Créer un compte étudiant |
| PATCH | `/admin/students/:id/status` | Activer / désactiver un compte (`{ "active": false }`) |
| POST | `/admin/announcements` | Publier une annonce + notifications ciblées |
| PATCH | `/admin/announcements/:id` | Modifier une annonce |
| DELETE | `/admin/announcements/:id` | Archiver une annonce |
| POST | `/admin/resources` | Ajouter une ressource |
| POST | `/admin/timetable` | Ajouter une séance |

## Exemple de connexion
`POST /auth/login`
```json
{"email":"etudiant@eduboard.cm","password":"Etudiant123!"}
```
Réponse : `{ "token": "...", "user": { ... } }`

## Limites fonctionnelles à finaliser
- Les fichiers pédagogiques doivent être déposés dans un stockage dédié (S3, Cloudinary ou équivalent) ; `fileUrl` conserve leur URL.
- La récupération de mot de passe est une réponse neutre, sans envoi d'e-mail à ce stade.
- Les vues d'administration de création/modification avancée sont exposées dans l'API, mais l'interface web de cette première livraison reste centrée sur la consultation et le tableau de bord.
- Les notes sont affichées uniquement après publication ; aucun calcul officiel de délibération n'est effectué.
- Pour un déploiement public, basculer SQLite vers PostgreSQL et configurer secrets, HTTPS, CORS et sauvegardes.
