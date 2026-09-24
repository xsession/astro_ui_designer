# Design mapping

## Source-derived GUI structure

The `GUI_design` page in `design.drawio` defines a 640 × 730 application window titled **MProg - Firmware Collector**.

| Draw.io element | Implemented role |
| --- | --- |
| Window frame `2` | 640 × 730 application shell |
| `9` | MProg title strip |
| `12`, `14`, `16`, `15` | File, Recents, Settings, Help menu triggers |
| `O54...-108` | EB/EL firmware search |
| `O54...-112` | Search results |
| `103` | Current / total workflow step |
| `97` | Next Step control |
| `99` + `100` | Instruction image panel |
| `101` + `102` | Operator instruction panel |
| `52`, `53` | File menu Save / Exit |
| `63`, `64`, `67`, `68` | Recents menu concept |
| `60`, `61`, `H1...-103` | Light/Dark/Manual-selector settings |
| `54`, `55` | Tutorial / About menu |
| `H1...-105` group | Release / product / modality / subsystem / component manual selector |

## Functional interpretation

The Draw.io wireframe describes appearance and menu choices but does not specify a complete runtime data model. The example therefore keeps source-derived labels/layout and adds a small local demonstration dataset solely to make the UI operable. Those sample EB/EL identifiers and step instructions are implementation fixtures, not claims from the Draw.io file.

The Hungarian note in the reference states that the GUI should open only when the API does not provide sufficient information, or when the application is deliberately started with the GUI. This behavior is documented as an integration requirement; the browser example always shows the GUI because no external API/bootstrap process exists in this sample.
