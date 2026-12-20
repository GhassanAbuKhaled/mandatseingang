// Die sieben Anfragen aus dem Eingang des Entwurfs (Bildschirm 1). Alle Personen, Firmen und Fälle
// sind fiktiv. Rechtsgebiet, Dringlichkeit und Fristen stehen bewusst nicht hier: Sie kommen aus der
// Triage, die beim Anlegen wirklich läuft.

export interface BeispielMandant {
  id: string;
  name: string;
  email: string;
  unternehmen: string | null;
}

export interface Beispiel {
  /** Stabiler Schlüssel, z. B. für Seeds und Aufzeichnungen. */
  schluessel: string;
  betreff: string;
  unternehmen: string | null;
  mandantId: string;
  /** Eingang (ISO, Europe/Berlin im Winter: +01:00). */
  eingang: string;
  text: string;
}

/** Mara Mandantin aus den Demo-Benutzern (Musterwerke GmbH). */
export const MARA_ID = '00000000-0000-4000-8000-000000000001';

/** Weitere fiktive Absender:innen der Beispiele; der Rollenwechsler zeigt sie nicht. */
export const BEISPIEL_MANDANTEN: readonly BeispielMandant[] = [
  {
    id: '00000000-0000-4000-8000-000000000004',
    name: 'Erika Mustermann',
    email: 'erika@musterkanzlei.test',
    unternehmen: 'Beispiel Logistik AG',
  },
  {
    id: '00000000-0000-4000-8000-000000000005',
    name: 'Jonas Beispiel',
    email: 'jonas@musterkanzlei.test',
    unternehmen: null,
  },
  {
    id: '00000000-0000-4000-8000-000000000006',
    name: 'Max Mustermann',
    email: 'max@musterkanzlei.test',
    unternehmen: 'Stadtwerke Beispielstadt',
  },
  {
    id: '00000000-0000-4000-8000-000000000007',
    name: 'Hanna Muster',
    email: 'hanna@musterkanzlei.test',
    unternehmen: 'Solarhof Muster eG',
  },
  {
    id: '00000000-0000-4000-8000-000000000008',
    name: 'Felix Beispielmann',
    email: 'felix@musterkanzlei.test',
    unternehmen: 'Muster Ventures GmbH',
  },
  {
    // Technisches Konto für Anfragen über das Kontaktformular der Website.
    id: '00000000-0000-4000-8000-000000000009',
    name: 'Kontaktformular',
    email: 'kontaktformular@musterkanzlei.test',
    unternehmen: null,
  },
];

/** Reihenfolge wie im Eingang des Entwurfs; die fortlaufende Nummer vergibt der Seed nach `eingang`. */
export const BEISPIELE: readonly Beispiel[] = [
  {
    schluessel: 'vorabinformation',
    betreff: 'Vorabinformation erhalten – Zuschlag an Mitbewerber',
    unternehmen: 'Musterwerke GmbH',
    mandantId: MARA_ID,
    eingang: '2026-12-19T08:47:00+01:00',
    text: `Sehr geehrte Damen und Herren,

wir haben uns an der Ausschreibung der Stadtwerke Musterstadt für Messdienstleistungen beteiligt. Am 14.12.2026 haben wir per E-Mail die Information erhalten, dass unser Angebot nicht berücksichtigt wird und der Zuschlag an einen Mitbewerber gehen soll. Als Grund wird ein angeblich unvollständiges Preisblatt genannt – das Preisblatt war aus unserer Sicht vollständig.

Können wir dagegen noch vorgehen, und bis wann müssen wir handeln?

Mit freundlichen Grüßen
Mara Mandantin, Musterwerke GmbH`,
  },
  {
    schluessel: 'datenpanne',
    betreff: 'Datenpanne im Kundenportal',
    unternehmen: 'Beispiel Logistik AG',
    mandantId: '00000000-0000-4000-8000-000000000004',
    eingang: '2026-12-18T16:40:00+01:00',
    text: `Sehr geehrte Damen und Herren,

heute Morgen, am 18.12.2026 gegen 7:30 Uhr, hat unser IT-Dienstleister festgestellt, dass Unbefugte über eine Sicherheitslücke in unserem Kundenportal auf Kundendaten zugreifen konnten. Nach erstem Stand sind Namen, Lieferadressen und Telefonnummern von rund 2.300 Kundinnen und Kunden betroffen; Zahlungsdaten liegen auf einem getrennten System. Das Portal ist seit Mittag abgeschaltet.

Müssen wir den Vorfall der Datenschutzbehörde melden, und bis wann? Die Betroffenen würden wir gern bis spätestens 22.12.2026 informieren – reicht das?

Mit freundlichen Grüßen
Erika Mustermann
Leiterin IT, Beispiel Logistik AG`,
  },
  {
    schluessel: 'kuendigung',
    betreff: 'Kündigung zum 31.01.2027 erhalten',
    unternehmen: null,
    mandantId: '00000000-0000-4000-8000-000000000005',
    eingang: '2026-12-16T11:02:00+01:00',
    text: `Guten Tag,

gestern, am 15.12.2026, hat mir mein Arbeitgeber die Kündigung zum 31.01.2027 per Boten nach Hause bringen lassen. Ich arbeite dort seit März 2019 als Konstrukteur; die Firma ist ein Maschinenbauunternehmen mit etwa 120 Beschäftigten und hat einen Betriebsrat. Als Grund steht im Schreiben nur „betriebliche Gründe“.

Stimmt die Kündigungsfrist überhaupt, und kann ich mich gegen die Kündigung wehren? Bis wann müsste ich etwas unternehmen?

Viele Grüße
Jonas Beispiel`,
  },
  {
    schluessel: 'netzentgelte',
    betreff: 'Festlegung zu Netzentgelten zugestellt',
    unternehmen: 'Stadtwerke Beispielstadt',
    mandantId: '00000000-0000-4000-8000-000000000006',
    eingang: '2026-12-15T14:20:00+01:00',
    text: `Sehr geehrte Damen und Herren,

die Landesregulierungsbehörde hat uns eine Festlegung zu den Netzentgelten für unser Stromverteilernetz zugestellt. Der Bescheid ist auf den 09.12.2026 datiert; wann genau er bei uns eingegangen ist, klärt unsere Poststelle gerade. Die festgelegten Entgelte liegen deutlich unter dem, was wir beantragt hatten.

Wir möchten dagegen vorgehen. Welche Frist gilt, und welche Unterlagen brauchen Sie von uns?

Freundliche Grüße
Max Mustermann
Leiter Netzwirtschaft, Stadtwerke Beispielstadt`,
  },
  {
    schluessel: 'netzanschluss',
    betreff: 'Netzanschluss für PV-Anlage verzögert',
    unternehmen: 'Solarhof Muster eG',
    mandantId: '00000000-0000-4000-8000-000000000007',
    eingang: '2026-12-12T09:31:00+01:00',
    text: `Guten Tag,

wir sind eine Energiegenossenschaft und planen auf einer Ackerfläche am Ortsrand eine Photovoltaik-Freiflächenanlage mit 750 kWp. Das Netzanschlussbegehren haben wir am 15.09.2026 beim örtlichen Netzbetreiber gestellt und die nachgeforderten Unterlagen am 02.10.2026 eingereicht. Seitdem haben wir weder einen Zeitplan noch einen Kostenvoranschlag erhalten; am Telefon heißt es nur, das Netz sei ausgelastet.

Wir möchten im Frühjahr bauen. Was können wir tun, damit es vorangeht?

Mit freundlichen Grüßen
Hanna Muster
Vorstand, Solarhof Muster eG`,
  },
  {
    schluessel: 'gesellschaftervereinbarung',
    betreff: 'Gesellschaftervereinbarung prüfen lassen',
    unternehmen: 'Muster Ventures GmbH',
    mandantId: '00000000-0000-4000-8000-000000000008',
    eingang: '2026-12-11T17:05:00+01:00',
    text: `Hallo zusammen,

wir sind ein Software-Start-up mit drei Gesellschaftern. Ein Investor soll mit 15 % einsteigen, und dafür liegt uns der Entwurf einer Gesellschaftervereinbarung vor (34 Seiten, auf Englisch). Wichtig sind uns vor allem die Zustimmungsvorbehalte, das Mitverkaufsrecht und die Regeln zur Abberufung des Geschäftsführers.

Unterschrieben werden soll in der Gesellschafterversammlung am 26.02.2027. Könnten Sie den Entwurf bis dahin prüfen? Was brauchen Sie dafür von uns?

Beste Grüße
Felix Beispielmann
Geschäftsführer, Muster Ventures GmbH`,
  },
  {
    schluessel: 'rueckruf',
    betreff: 'Bitte um Rückruf',
    unternehmen: null,
    mandantId: '00000000-0000-4000-8000-000000000009',
    eingang: '2026-12-19T07:58:00+01:00',
    text: 'Guten Tag, ich bitte um einen Rückruf. Es geht um ein Schreiben, das wir bekommen haben – das möchte ich lieber am Telefon besprechen als hier im Formular. Sie erreichen mich werktags vormittags unter der angegebenen Nummer. Danke! Karin Beispiel',
  },
];
