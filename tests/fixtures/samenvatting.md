# Testfixtures OpenWrite

Deze map wordt gevuld door `npm run fixtures` (script: `scripts/generate-fixtures.mjs`).

| Bestand | Doel |
| --- | --- |
| `kwartaalrapport.docx` | Geldig OOXML-pakket met kop, opmaak, tabel en alinea's. |
| `macro-test.docx` | DOCX met een `vbaProject.bin`-blob; de import voert nooit macro's uit. |
| `path-traversal.docx` | DOCX met kwaadwillige zip-paden (`../`); de import negeert deze. |
| `ongeldig.docx` | Platte tekst met .docx-extensie; moet een nette fout geven. |
| `leeg.docx` | Geldig maar leeg document. |
| `voorbeeld.rtf` | RTF met opmaak, euroteken en meerdere alinea's. |
| `voorbeeld.txt` | Platte tekst met tabs. |
| `ontvangers.csv` | Gegevensbron voor samenvoegen (puntkomma, Nederlandse koppen). |

Let op: dit zijn synthetische fixtures. Er is geen echte Microsoft Word- of LibreOffice-installatie gebruikt om ze te maken of te controleren.
