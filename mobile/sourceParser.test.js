const assert = require('node:assert/strict');
const {
  hasCompanyKeyword,
  hasLegalForm,
  isCompanyLine,
  POSTAL_AREAS,
  parseRecipientLines,
  parseSourceData
} = require('./sourceParser');

function source(parts) {
  return parts.join('\n');
}

function testLegalForms() {
  for (const value of ['Muster GmbH', 'Muster G.m.b.H.', 'Muster AG', 'Muster A.G.', 'Muster e.V.', 'Muster e. V.', 'Muster GmbH & Co. KG', 'Muster Ltd.', 'Muster LLC', 'Muster S.à r.l.']) {
    assert.equal(hasLegalForm(value), true, `Rechtsform nicht erkannt: ${value}`);
  }
  assert.equal(hasLegalForm('Lager'), false, 'AG darf nicht in gewöhnlichen Wörtern erkannt werden');
  assert.equal(hasCompanyKeyword('Schmidt Elektrobau'), true);
  assert.equal(hasCompanyKeyword('Mustermann Immobilienverwaltung'), true);
}

function testRecipientClassification() {
  assert.deepEqual(parseRecipientLines(['Blumenservice']), { hasRecipient: true, firma: 'Blumenservice', vorname: '', name: '' });
  assert.deepEqual(parseRecipientLines(['Müller']), { hasRecipient: true, firma: 'Müller', vorname: '', name: '' });
  assert.deepEqual(parseRecipientLines(['Max Muster']), { hasRecipient: true, firma: '', vorname: 'Max', name: 'Muster' });
  assert.deepEqual(parseRecipientLines(['Anna Maria Schmidt']), { hasRecipient: true, firma: '', vorname: 'Anna Maria', name: 'Schmidt' });
  assert.deepEqual(parseRecipientLines(['Max Muster', 'Schmidt Elektrotechnik']), { hasRecipient: true, firma: 'Schmidt Elektrotechnik', vorname: 'Max', name: 'Muster' });
  assert.deepEqual(parseRecipientLines(['Klum Service Müller']), { hasRecipient: true, firma: 'Klum Service Müller', vorname: '', name: '' });
}

function testBillingPriority() {
  const values = parseSourceData(source([
    'Rechnungsadresse',
    'Rechnung Technik GmbH',
    'Rechnungsstraße 2',
    '12345 Rechnungsstadt',
    'Anschlussnehmer',
    'Max Muster',
    'Anschlussstraße 17',
    '63633 Birstein',
    'Anschlussstandort',
    'Standortweg 8',
    '63633 Kirchbracht',
    'Tiefbau'
  ]));
  assert.equal(values.Name, '');
  assert.equal(values.Vorname, '');
  assert.equal(values['Geburtsdatum bei Privatpersonen bzw RegistergerichtRegisternummer der Firma'], 'Rechnung Technik GmbH');
  assert.equal(values.Straße, 'Rechnungsstraße');
  assert.equal(values.HausNr, '2');
  assert.equal(values.Postleitzahl_2, '12345');
  assert.equal(values.Ort_2, 'Rechnungsstadt');
  assert.equal(values['Straße ggf Anschlussnutzer'], 'Standortweg');
  assert.equal(values['HausNr ggf Anschlussnutzer'], '8');
  assert.equal(values['Ortsteil  FlurstückNr  Etage'], 'Kirchbracht');
}

function testAddressOnlyBillingAndFallback() {
  const values = parseSourceData(source([
    'Rechnungsadresse',
    'Rechnungsstraße 2',
    '12345 Rechnungsstadt',
    'Anschlussnehmer',
    'Max Muster',
    'Anschlussstraße 17',
    '63633 Birstein',
    'Anschlussstandort',
    'Standortweg 8',
    '63633 Kirchbracht',
    'Tiefbau'
  ]));
  assert.equal(values.Vorname, 'Max');
  assert.equal(values.Name, 'Muster');
  assert.equal(values.Straße, 'Rechnungsstraße');
  assert.equal(values.HausNr, '2');

  const withoutBilling = parseSourceData(source([
    'Anschlussnehmer', 'Max Muster', 'Anschlussstraße 17', '63633 Birstein',
    'Anschlussstandort', 'Standortweg 8', '63633 Kirchbracht', 'Tiefbau'
  ]));
  assert.equal(withoutBilling.Straße, 'Anschlussstraße');
  assert.equal(withoutBilling.HausNr, '17');
}

function testContactCheckboxes() {
  const both = parseSourceData(source([
    'Anschlussnehmer', 'Max Muster', 'Musterstraße 1', '63633 Birstein',
    'Kontaktdaten:', 'Telefon: 06000 12345', 'E-Mail: max@example.de',
    'Anschlussstandort', 'Standortweg 2', '63633 Kirchbracht', 'Tiefbau'
  ]));
  assert.equal(both.P, '');
  assert.equal(both.Q, '');
  assert.equal(both.R, 'x');
  assert.equal(both['Telefon Fax EMail'], 'max@example.de');

  const phoneOnly = parseSourceData(source([
    'Anschlussnehmer', 'Max Muster', 'Musterstraße 1', '63633 Birstein',
    'Kontaktdaten:', 'Telefon: 06000 12345',
    'Anschlussstandort', 'Standortweg 2', '63633 Kirchbracht', 'Tiefbau'
  ]));
  assert.equal(phoneOnly.P, 'x');
  assert.equal(phoneOnly.Q, '');
  assert.equal(phoneOnly.R, '');

  const noContact = parseSourceData(source([
    'Anschlussnehmer', 'Max Muster', 'Musterstraße 1', '63633 Birstein',
    'Anschlussstandort', 'Standortweg 2', '63633 Kirchbracht', 'Tiefbau'
  ]));
  assert.equal(noContact.P, '');
  assert.equal(noContact.Q, '');
  assert.equal(noContact.R, '');
}

function testMunicipalityAndDistrictResolution() {
  const samples = [
    ['63633', 'Birstein', 'Kirchbracht'],
    ['63699', 'Kefenrod', 'Hitzkirchen'],
    ['63636', 'Brachttal', 'Hellstein'],
    ['63637', 'Jossgrund', 'Oberndorf'],
    ['63639', 'Flörsbachtal', 'Flörsbach'],
    ['63628', 'Bad Soden-Salmünster', 'Mernes'],
    ['63599', 'Biebergemünd', 'Wirtheim'],
    ['63594', 'Hasselroth', 'Gondsroth'],
    ['63589', 'Linsengericht', 'Altenhaßlau'],
    ['63607', 'Wächtersbach', 'Aufenau'],
    ['63579', 'Freigericht', 'Somborn'],
    ['63584', 'Gründau', 'Lieblos']
  ];
  for (const [postal, municipality, district] of samples) {
    const values = parseSourceData(source([
      'Anschlussnehmer', 'Max Muster', 'Musterstraße 1', `${postal} ${municipality}`,
      'Anschlussstandort', 'Standortweg 2', `${postal} ${municipality} ${district}`, 'Tiefbau'
    ]));
    assert.equal(values.Ort_2, municipality, `Gemeinde falsch für ${postal}`);
    assert.equal(values['Ortsteil  FlurstückNr  Etage'], district, `Ortsteil falsch für ${postal}`);
  }
  assert.equal(POSTAL_AREAS['63637'].gemeinde, 'Jossgrund');
  assert.deepEqual(POSTAL_AREAS['63637'].ortsteile, ['Burgjoß', 'Lettgenbrunn', 'Oberndorf', 'Pfaffenhausen']);
  assert.equal(POSTAL_AREAS['63619'].gemeinde, 'Bad Orb');

  const wrongPostal = parseSourceData(source([
    'Anschlussnehmer', 'Max Muster', 'Musterstraße 1', '63636 Jossgrund',
    'Anschlussstandort', 'Standortweg 2', '99999 Jossgrund Oberndorf', 'Tiefbau'
  ]));
  assert.equal(wrongPostal.Postleitzahl_2, '63637');
  assert.equal(wrongPostal.Ort_2, 'Jossgrund');
  assert.equal(wrongPostal.Postleitzahl, '63637');
  assert.equal(wrongPostal.Ort, 'Jossgrund');
  assert.equal(wrongPostal['Ortsteil  FlurstückNr  Etage'], 'Oberndorf');
}

testLegalForms();
testRecipientClassification();
testBillingPriority();
testAddressOnlyBillingAndFallback();
testContactCheckboxes();
testMunicipalityAndDistrictResolution();
console.log('sourceParser.test.js: alle Tests bestanden');
