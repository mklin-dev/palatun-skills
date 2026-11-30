[← Accueil](../README.md)

# ✅ verif-feature

Prouver au lieu d'affirmer : Claude vérifie une partie ou une branche finie et rend un bilan qui
dit si elle est prête. Il audite aussi du code déjà là, une feature ou une app entière, contre
les mêmes règles : « audite la feature X ».

<img src="img/verif-etapes.svg" alt="Les étapes : préparer, simplifier, prouver (toujours) et relire en même temps, corriger, bilan" width="100%">

<img src="img/verif-relecture.svg" alt="Un relecteur neuf lit le diff sur trois axes ; une commande confirme le constat qu'elle reproduit, un vérificateur classe les constats qu'aucune commande ne reproduit : confirmé, plausible, préexistant ou réfuté" width="100%">

Les règles exactes (chaque étape, les chemins à risque, la lecture seule, la forme du bilan, ce
qu'un projet règle dans son `AGENTS.md`) : [le skill](../plugins/palatun/skills/verif-feature/SKILL.md).
