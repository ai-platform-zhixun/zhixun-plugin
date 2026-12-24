# Zhixun Office plugin design and acceptance

[0.30.21 home mark, editor titles and upgrade checks](architecture/OFFICE-BRAND.en.md)

[0.30.18 single-user Web deployment, permissions and rollback](architecture/SINGLE-USER-WEB.md)

[0.30.3 公共源码、双包构建和单用户 Web 验收边界](architecture/SHARED-PACKAGES.md) · 本轮状态优先于下文早期路径和分阶段记录。

English | [中文](README.zh.md)

Start with the [Word workbench product requirements](word/WORD-PRD.md) to review the materials employees have, the tasks they need to complete and the results they can accept. The draft distinguishes proposed targets from released capabilities.

To start an open-source adoption assessment in the Word template center, read the [user guide](word/templates/OPEN-SOURCE-REVIEW.md). To add a similar template, see the [template development guide](word/WORD-TEMPLATE-DEVELOPMENT.md).

| Task | Documentation |
| --- | --- |
| Preserve the Windows desktop app and support production Web access on Linux (in progress) | [Implementation and acceptance index](verification/OFFICE-DUAL-RUNTIME.md) · [R1 review document](verification/LINUX-WEB-REVIEW-R1.md) · [Requirements and acceptance](architecture/OFFICE-DUAL-RUNTIME-PRD.md) · [Design](architecture/OFFICE-DUAL-RUNTIME.md) · [Implementation plan](superpowers/plans/2026-12-22-office-dual-runtime.md) |
| Start or resume a workbook and prepare a task | [Excel welcome page requirements](sheets/EXCEL-PRD.md) · [Verification in the desktop app and Microsoft Excel](verification/EXCEL-HOME.md) |
| Excel business scenarios, charts and priorities | [Implementation plan](superpowers/plans/2026-12-21-excel-evaluation.md) · [Assistant starters](superpowers/plans/2026-12-21-excel-starters.md) · [Evaluation log](verification/EXCEL-EVALUATION.md) |
| Review the first simulated employee tasks, failures and retest criteria | [Word workbench evaluation](verification/WORD-ROUND-1.md) |
| Assign permissions, route requests and execute actions across the editors | [Office runtime architecture](architecture/OFFICE-ARCHITECTURE.md) |
| Add multiple sources, process large files and limit model input | [Writing from sources in Word](word/WORD-MATERIALS.md) |
| Work with selections, track changes, verify sources and protect originals | [Writing assistance](word/WORD-COWRITING.md) |
| Hide history, search across editors, resume work and change models | [Conversations and model selection](architecture/CONVERSATIONS.md) · [Resuming work in all three editors](verification/OFFICE-CONVERSATIONS.md) |
| Recalculate sheets, draft slides, stop and resume | [Editing and recovery in Excel and PowerPoint](architecture/SHEETS-AND-SLIDES.md) |
| Check earlier Word session isolation and migration | [Word history checks](verification/WORD-SESSIONS.md) |
| Draft reports and minutes from meeting materials | [Open-source adoption assessment](word/templates/OPEN-SOURCE-REVIEW.md) · [Technical Architecture Committee minutes](word/templates/COMMITTEE-MINUTES.md) |
| Check which capabilities have been tested | [Office runtime verification](verification/OFFICE-VERIFICATION.md) · [Writing from sources verification](verification/WORD-MATERIALS.md) |

## Maintaining these documents

- Keep shared runtime constraints in `architecture/` and cross-template Word rules in `word/`. Each template documents only its own business rules in `word/templates/`.
- Record versions, samples, results and gaps in `verification/`. Keep test data and scoring rules in the [test directory](../tests/word/templates/).
- Keep master files, covers and template-specific skills in their existing source locations. For source and workbench installation instructions, see the [project directory](../).

[Independent engine requirements and design](architecture/OFFICE-INDEPENDENT.md) · [Implementation plan](superpowers/plans/2026-12-23-independent-engine.md)
