import { createHash, randomUUID } from 'node:crypto';
import { PrismaClient, QuestionStatus } from '@prisma/client';
import { STARTER_SOURCE } from '../src/common/starter-source';

// Original introductory practice items. These are not past examination questions.
type Sample = [code: string, question: string, options: [string, string, string], answer: number, explanation: string];
const SAMPLES: Sample[] = [
  ['ENG', 'Which word is a noun in the sentence “The child laughed”?', ['The', 'child', 'laughed'], 1, 'Child names a person.'],
  ['MTH', 'What is the value of 3/4 + 1/4?', ['1', '1/2', '3/8'], 0, 'The fractions have the same denominator, so add the numerators.'],
  ['CIV', 'Which action demonstrates responsible citizenship?', ['Damaging public property', 'Ignoring all community rules', 'Taking part in a community clean-up'], 2, 'Caring for shared public spaces is a civic responsibility.'],
  ['PHY', 'What is the SI unit of force?', ['Joule', 'Newton', 'Watt'], 1, 'Force is measured in newtons.'],
  ['CHM', 'Which of these is a chemical element?', ['Water', 'Oxygen', 'Carbon dioxide'], 1, 'Oxygen is an element. Water and carbon dioxide are compounds.'],
  ['BIO', 'Which part of a plant usually absorbs water from the soil?', ['Roots', 'Flowers', 'Leaves'], 0, 'Roots absorb water and mineral nutrients from the soil.'],
  ['AGR', 'Why is crop rotation useful?', ['It can help maintain soil fertility', 'It removes the need for water', 'It makes every crop mature overnight'], 0, 'Rotating crops can improve nutrient management and interrupt pest cycles.'],
  ['FMT', 'What is the derivative of x² with respect to x?', ['x', '2x', 'x³'], 1, 'The power rule gives 2x.'],
  ['GEO', 'Which instrument measures rainfall?', ['Rain gauge', 'Barometer', 'Wind vane'], 0, 'A rain gauge measures the amount of rainfall.'],
  ['PHE', 'Which activity mainly develops aerobic endurance?', ['A sustained brisk walk', 'One short jump', 'Sitting quietly'], 0, 'Sustained activity raises the heart rate over time.'],
  ['HLT', 'Which habit helps prevent the spread of common infections?', ['Sharing used tissues', 'Washing hands with soap', 'Skipping handwashing after using the toilet'], 1, 'Handwashing with soap helps remove germs.'],
  ['FNS', 'Which nutrient is a major source of energy in many diets?', ['Carbohydrate', 'Vitamin C', 'Water'], 0, 'Carbohydrates provide energy for the body.'],
  ['TDR', 'What does a scale of 1:100 mean on a drawing?', ['1 unit represents 100 units in reality', '100 units represent 1 unit in reality', 'The drawing is full size'], 0, 'A scale of 1:100 represents each real unit as one hundredth of a unit.'],
  ['CMP', 'Which device is used to enter text into a computer?', ['Monitor', 'Keyboard', 'Printer'], 1, 'A keyboard is an input device.'],
  ['GOV', 'Which branch of government generally makes laws?', ['Judiciary', 'Legislature', 'Executive'], 1, 'The legislature makes laws.'],
  ['LIT', 'A direct comparison without “like” or “as” is called what?', ['Metaphor', 'Simile', 'Alliteration'], 0, 'A metaphor describes one thing in terms of another.'],
  ['HIS', 'Which city became Nigeria’s capital in 1991?', ['Lagos', 'Abuja', 'Kano'], 1, 'Abuja became the federal capital in 1991.'],
  ['CRS', 'In the Christian Bible, which figure is known for building an ark?', ['Noah', 'David', 'Solomon'], 0, 'The account of Noah and the ark appears in Genesis.'],
  ['IRS', 'What is the name of the holy book of Islam?', ['Torah', 'Qur’an', 'Psalms'], 1, 'The Qur’an is the central holy text of Islam.'],
  ['HAU', 'A Hausa greeting is which of the following?', ['Sannu', 'Goodbye', 'Merci'], 0, 'Sannu is a common Hausa greeting.'],
  ['YOR', 'Which Yoruba expression is commonly used to greet someone in the morning?', ['E káàárọ̀', 'Bonsoir', 'Good night'], 0, 'E káàárọ̀ is a morning greeting.'],
  ['IGB', 'Which expression means “thank you” in Igbo?', ['Daalụ', 'Bonjour', 'Na gode'], 0, 'Daalụ is an Igbo expression of thanks.'],
  ['FRE', 'What does “bonjour” mean in French?', ['Good morning or hello', 'Good night', 'Thank you'], 0, 'Bonjour is a common daytime greeting.'],
  ['ARA', 'What does “shukran” mean in Arabic?', ['Thank you', 'Goodbye', 'Book'], 0, 'Shukran means thank you.'],
  ['VAS', 'Which of these is a primary colour in traditional painting?', ['Green', 'Blue', 'Orange'], 1, 'Red, yellow and blue are the traditional primary colours.'],
  ['MUS', 'What is the steady underlying pulse in music called?', ['Beat', 'Verse', 'Chord'], 0, 'The beat is the regular pulse heard or felt in music.'],
  ['HOM', 'What is a household budget used for?', ['Planning income and spending', 'Measuring rainfall', 'Recording musical notes'], 0, 'A budget helps a household plan its income and expenses.'],
  ['CAT', 'What should be done before preparing food?', ['Wash hands with soap and water', 'Leave ingredients uncovered outdoors', 'Use an unwashed work surface'], 0, 'Clean hands help keep food preparation hygienic.'],
  ['ECO', 'What does the term scarcity describe?', ['Unlimited resources', 'Limited resources relative to wants', 'A fall in every price'], 1, 'Scarcity occurs because resources are limited relative to human wants.'],
  ['COM', 'What is a wholesaler’s usual role?', ['Selling goods in bulk to retailers', 'Setting all national tax rates', 'Producing every product sold'], 0, 'Wholesalers commonly buy in bulk and sell to retailers.'],
  ['ACC', 'Which statement shows assets, liabilities and equity at a date?', ['Statement of financial position', 'Sales invoice', 'Cash receipt'], 0, 'The statement of financial position shows these balances at a given date.'],
  ['MKT', 'Which is one of the traditional four Ps of marketing?', ['Price', 'Payroll', 'Production shift'], 0, 'The four Ps are product, price, place and promotion.'],
  ['EIM', 'What is the unit of electrical current?', ['Ampere', 'Volt', 'Ohm'], 0, 'Electrical current is measured in amperes.'],
  ['BLD', 'What does a building floor plan show?', ['A view of the layout from above', 'Only the building’s roof colour', 'The age of each worker'], 0, 'A floor plan shows the arrangement of spaces viewed from above.'],
  ['MWT', 'Which of these is a metal?', ['Aluminium', 'Rubber', 'Glass'], 0, 'Aluminium is a metal.'],
  ['WWD', 'Which property is important when choosing timber for furniture?', ['Strength', 'Magnetic attraction', 'Ability to dissolve in water'], 0, 'Suitable strength helps furniture support its intended load.'],
  ['AUT', 'What is the purpose of engine oil?', ['Reducing friction between moving parts', 'Increasing tyre pressure', 'Cooling the passenger seats'], 0, 'Engine oil lubricates moving parts and helps reduce wear.'],
  ['SPV', 'What does a photovoltaic cell convert into electricity?', ['Sunlight', 'Sound', 'Wind directly'], 0, 'Photovoltaic cells convert light energy into electrical energy.'],
  ['FGM', 'What is a garment pattern used for?', ['Guiding the cutting of fabric', 'Measuring air pressure', 'Calculating interest'], 0, 'A pattern provides shapes used to cut fabric pieces.'],
  ['LVS', 'What is a balanced feed intended to provide for livestock?', ['Required nutrients', 'Only water', 'Only colour'], 0, 'Balanced feed supplies nutrients needed for maintenance and growth.'],
  ['BCO', 'Why are reusable beauty tools cleaned between clients?', ['To maintain hygiene', 'To change their colour', 'To make them heavier'], 0, 'Cleaning helps maintain hygiene between uses.'],
  ['CHR', 'What is the purpose of a computer’s memory?', ['Holding data and instructions for processing', 'Printing documents', 'Supplying electricity from sunlight'], 0, 'Memory holds data and instructions that the computer uses.'],
  ['HCP', 'What does horticulture commonly involve?', ['Growing fruits, vegetables and ornamental plants', 'Repairing vehicle engines', 'Keeping financial accounts'], 0, 'Horticulture includes the cultivation of these plants.'],
];

// Run explicitly when starter material is wanted. Existing published banks and
// existing starter records are left untouched.
export async function seedStudySamples(prisma: PrismaClient) {
  const subjects = await prisma.subject.findMany({
    where: { examBody: { code: { in: ['WAEC', 'NECO'] } }, questions: { none: { status: QuestionStatus.PUBLISHED } } },
    select: { id: true, code: true, examBody: { select: { code: true } } },
  });
  const samples = new Map(SAMPLES.map(sample => [sample[0], sample]));
  const candidates = subjects.flatMap(subject => {
    const sample = samples.get(subject.code);
    if (!sample) return [];
    const fingerprint = createHash('sha256').update('kindness-study-starter-v1:' + subject.examBody.code + ':' + subject.code).digest('hex');
    return [{ subject, sample, fingerprint }];
  });
  const existing = await prisma.question.findMany({
    where: { fingerprint: { in: candidates.map(c => c.fingerprint) } }, select: { fingerprint: true },
  });
  const used = new Set(existing.map(q => q.fingerprint));
  const rows = candidates.filter(c => !used.has(c.fingerprint)).map(({ subject, sample, fingerprint }) => ({
    id: randomUUID(), subjectId: subject.id, fingerprint, stem: sample[1], explanation: sample[4],
    status: QuestionStatus.PUBLISHED, source: STARTER_SOURCE,
    options: sample[2].map((_, index) => {
      const original = (index + parseInt(fingerprint.slice(0, 2), 16) % 3) % 3;
      return { label: ['A', 'B', 'C'][index], text: sample[2][original], isCorrect: original === sample[3] };
    }),
  }));
  if (!rows.length) return 0;
  await prisma.$transaction([
    prisma.question.createMany({ data: rows.map(({ options, ...row }) => row) }),
    prisma.option.createMany({ data: rows.flatMap(row => row.options.map(option => ({ ...option, questionId: row.id }))) }),
  ]);
  return rows.length;
}
