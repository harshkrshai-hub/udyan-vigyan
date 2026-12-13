const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { initDatabase, queryOne, queryAll, execute, saveDatabase } = require('./db');

const UPLOAD_ROOT = path.join(__dirname, '..', 'uploads');

/**
 * Generate a valid single-page PDF buffer with clean Horticulture study content.
 */
function buildPdfBuffer(title, subtitle, lines) {
  const esc = (str) =>
    String(str)
      .replace(/\\/g, '\\\\')
      .replace(/\(/g, '\\(')
      .replace(/\)/g, '\\)')
      .replace(/[^\x20-\x7E]/g, ' ');

  const contentLines = [
    'BT',
    '/F1 18 Tf',
    '54 750 Td',
    `(${esc('UDYAN VIGYAN - BY HARSH KUMAR')}) Tj`,
    '0 -26 Td',
    '/F1 15 Tf',
    `(${esc(title)}) Tj`,
    '0 -20 Td',
    '/F1 10 Tf',
    `(${esc(subtitle)}) Tj`,
    '0 -22 Td',
    `(${esc('------------------------------------------------------------------------')}) Tj`,
    '0 -20 Td',
    '/F1 11 Tf',
  ];

  lines.forEach((line) => {
    contentLines.push(`(${esc(line)}) Tj`);
    contentLines.push('0 -18 Td');
  });

  contentLines.push('0 -20 Td');
  contentLines.push('/F1 9 Tf');
  contentLines.push(
    `(${esc('Prepared for ICAR AIEEA PG Horticulture / JRF / M.Sc. Entrance | Learn Horticulture, Grow Your Future.')}) Tj`
  );
  contentLines.push('ET');

  const streamData = contentLines.join('\n');
  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${Buffer.byteLength(streamData, 'utf8')} >>\nstream\n${streamData}\nendstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }
  const xrefOffset = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, 'utf8');
}

async function seedIfNeeded({ force = false } = {}) {
  await initDatabase();

  if (!fs.existsSync(UPLOAD_ROOT)) {
    fs.mkdirSync(UPLOAD_ROOT, { recursive: true });
  }

  const existingSubjects = queryOne('SELECT COUNT(*) AS count FROM subjects');
  if (!force && existingSubjects && existingSubjects.count > 0) {
    return;
  }

  // 1. Seed Admin (Harsh Kumar) and Demo Student
  const adminEmail = (process.env.ADMIN_EMAIL || 'harsh@udyanvigyan.in').toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD || 'UdyanAdmin@2026';

  let admin = queryOne('SELECT id FROM users WHERE email = ?', [adminEmail]);
  if (!admin) {
    const res = execute(
      `INSERT INTO users (name, email, password_hash, role, target_exam, college)
       VALUES (?, ?, ?, 'admin', ?, ?)`,
      [
        'Harsh Kumar',
        adminEmail,
        bcrypt.hashSync(adminPassword, 10),
        'ICAR AIEEA PG Mentor',
        'Udyan Vigyan',
      ],
      { persist: false }
    );
    admin = { id: res.lastInsertRowid };
  }

  const demoStudentEmail = 'student@udyanvigyan.in';
  if (!queryOne('SELECT id FROM users WHERE email = ?', [demoStudentEmail])) {
    execute(
      `INSERT INTO users (name, email, password_hash, role, target_exam, college)
       VALUES (?, ?, ?, 'student', ?, ?)`,
      [
        'Aarav Sharma',
        demoStudentEmail,
        bcrypt.hashSync('Student@123', 10),
        'ICAR AIEEA PG Horticulture',
        'GBPUAT Pantnagar',
      ],
      { persist: false }
    );
  }

  // 2. Seed Major Horticulture Subjects (A - D)
  const subjectsData = [
    {
      code: 'A',
      slug: 'pomology',
      name: 'POMOLOGY',
      subtitle: 'Fruit Science & Canopy Management',
      description:
        'Comprehensive coverage of tropical, subtropical, arid, and temperate fruit crops, rootstocks, propagation methods, HDP, PGR applications, and physiological disorders.',
      topics: [
        'Mango, Banana, Citrus, Guava, Papaya, Grapes, Apple & Litchi',
        'High-Density Planting (HDP) & Meadow Orcharding',
        'Rootstocks, Propagation & Plant Growth Regulators',
        'Physiological Disorders (Spongy Tissue, Malformation, Bitter Pit)',
      ],
      accent_color: '#166534',
      sort_order: 1,
    },
    {
      code: 'B',
      slug: 'olericulture',
      name: 'OLERICULTURE',
      subtitle: 'Vegetable Science & Seed Production',
      description:
        'Complete ICAR syllabus on solanaceous, cole, cucurbitaceous, bulb, root, and leafy vegetables, F1 hybrid breeding, protected cultivation, and quality seed production.',
      topics: [
        'Tomato, Brinjal, Chilli, Potato, Onion, Garlic & Okra',
        'Cole Crops (Cauliflower, Cabbage, Knol-khol) & Cucurbits',
        'Sex Expression, Heterosis Breeding & Grafting',
        'Polyhouse Cultivation & Vegetable Seed Technology',
      ],
      accent_color: '#15803d',
      sort_order: 2,
    },
    {
      code: 'C',
      slug: 'floriculture',
      name: 'FLORICULTURE AND LANDSCAPING',
      subtitle: 'Ornamental Crops, Gardens & Post-Harvest',
      description:
        'Master commercial cut flowers, loose flowers, lawn management, Mughal/English/Japanese garden styles, bonsai, and vase-life extension technologies.',
      topics: [
        'Rose, Chrysanthemum, Carnation, Gladiolus, Gerbera & Orchids',
        'Marigold, Jasmine, Tuberose & Dry Flower Technology',
        'Principles of Landscaping & Historic Garden Styles',
        'Pulsing, Cold Chain & Post-Harvest Physiology of Cut Flowers',
      ],
      accent_color: '#0f766e',
      sort_order: 3,
    },
    {
      code: 'D',
      slug: 'spices-plantation',
      name: 'SPICES AND PLANTATION CROPS',
      subtitle: 'Spices, Condiments & Beverage Crops',
      description:
        'High-yield study modules on major and seed spices, plantation crops, processing, curing, grading, active principles, and national research institutes (IISR, CPCRI, CCRI).',
      topics: [
        'Black Pepper, Cardamom, Turmeric, Ginger, Cumin & Coriander',
        'Coconut, Arecanut, Cashew, Oil Palm & Cocoa',
        'Tea, Coffee & Rubber Cultivation and Processing',
        'Active Principles (Piperine, Curcumin, Eugenol, Capsaicin)',
      ],
      accent_color: '#14532d',
      sort_order: 4,
    },
  ];

  const subjectMap = {};
  for (const s of subjectsData) {
    let existing = queryOne('SELECT id FROM subjects WHERE slug = ?', [s.slug]);
    if (!existing) {
      const res = execute(
        `INSERT INTO subjects (code, slug, name, subtitle, description, topics_json, accent_color, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          s.code,
          s.slug,
          s.name,
          s.subtitle,
          s.description,
          JSON.stringify(s.topics),
          s.accent_color,
          s.sort_order,
        ],
        { persist: false }
      );
      existing = { id: res.lastInsertRowid };
    }
    subjectMap[s.slug] = existing.id;
  }

  // 3. Seed Study Materials & PYQs with actual generated PDFs
  const resourcesData = [
    {
      title: 'Mango, Banana & Citrus Complete Revision Notes',
      description:
        'High-yield tabular notes covering botanical classification, chromosome numbers, commercial varieties, HDP spacing, rootstocks, and major disorders for ICAR AIEEA PG.',
      subject_slug: 'pomology',
      category: 'notes',
      exam_tag: 'ICAR AIEEA PG',
      year: 2026,
      is_popular: 1,
      download_count: 428,
      fileName: 'pomology-tropical-fruits-notes.pdf',
      pdfLines: [
        '1. Mango (Mangifera indica, 2n=40, Family: Anacardiaceae)',
        '   - Origin: Indo-Burma region. Inflorescence: Panicle.',
        '   - Hybrid Varieties: Mallika (Neelum x Dashehari), Amrapali (Dashehari x Neelum).',
        '   - Amrapali is ideal for HDP (2.5m x 2.5m, 1600 plants/ha).',
        '   - Spongy tissue disorder is severe in Alphonso; Ratna & Arka Puneet are free.',
        '2. Banana (Musa spp., 2n=22, 33, 44, Family: Musaceae)',
        '   - Propagation: Sword suckers (500-750g) and tissue culture plantlets.',
        '   - Panama wilt (Fusarium oxysporum f.sp. cubense); Bunchy top transmitted by Pentalonia.',
        '3. Citrus (Citrus spp., 2n=18, Family: Rutaceae)',
        '   - Rangpur lime & Rough lemon are widely used rootstocks.',
        '   - Citrus greening (HLB) vector: Diaphorina citri (Citrus psylla).',
      ],
    },
    {
      title: 'Temperate Fruits & Rootstock Compendium',
      description:
        'Apple, Pear, Peach, Plum, Walnut & Almond chilling hour requirements, Malling & Malling-Merton clonal rootstocks, and training systems.',
      subject_slug: 'pomology',
      category: 'cheatsheet',
      exam_tag: 'ICAR JRF',
      year: 2026,
      is_popular: 1,
      download_count: 315,
      fileName: 'pomology-temperate-rootstocks.pdf',
      pdfLines: [
        '1. Apple (Malus x domestica, 2n=34, Family: Rosaceae)',
        '   - Chilling requirement: 800-1500 hours below 7 deg C.',
        '   - Clonal Rootstocks: M-9 (Dwarf), M-27 (Ultra-dwarf), MM-106 (Semi-dwarf, woolly aphid resistant).',
        '   - Bitter pit disorder: Calcium deficiency.',
        '2. Pear (Pyrus communis) & Peach (Prunus persica, 2n=16)',
        '   - Quince-A and Quince-C are dwarfing rootstocks for pear.',
        '   - Flordasun and Shan-e-Punjab are low-chill peach cultivars.',
      ],
    },
    {
      title: 'Physiological Disorders of Fruit & Vegetable Crops',
      description:
        'One-page rapid-revision matrix linking every physiological disorder (Black tip, Hen & Chicken, Blossom End Rot, Whiptail, Hollow stem) to its exact causal factor.',
      subject_slug: 'pomology',
      category: 'notes',
      exam_tag: 'ICAR AIEEA PG',
      year: 2025,
      is_popular: 1,
      download_count: 512,
      fileName: 'physiological-disorders-matrix.pdf',
      pdfLines: [
        'Mango Black Tip: Brick kiln fumes (SO2, CO, Ethylene) + Boron deficiency.',
        'Mango Jhumka (Clustering): Improper pollination & low temperature.',
        'Grape Hen & Chicken / Millerandage: Boron deficiency.',
        'Guava Bronzing: Zinc deficiency.',
        'Tomato Blossom End Rot (BER): Calcium deficiency + moisture fluctuation.',
        'Cauliflower Whiptail: Molybdenum deficiency in acidic soils.',
        'Cauliflower Browning / Hollow Stem: Boron deficiency / excess Nitrogen.',
      ],
    },
    {
      title: 'Solanaceous & Cole Crops Master Notes',
      description:
        'Detailed ICAR JRF study guide on Tomato, Brinjal, Chilli, Potato, Cauliflower, and Cabbage: self-incompatibility, male sterility, and F1 seed production.',
      subject_slug: 'olericulture',
      category: 'notes',
      exam_tag: 'ICAR AIEEA PG',
      year: 2026,
      is_popular: 1,
      download_count: 389,
      fileName: 'olericulture-solanaceous-cole-notes.pdf',
      pdfLines: [
        '1. Tomato (Solanum lycopersicum, 2n=24): Red pigment Lycopene (max at 21-24 deg C).',
        '   - Pusa Ruby, Arka Vikas, Arka Rakshak (triple disease resistant).',
        '2. Brinjal (Solanum melongena, 2n=24): Little leaf transmitted by Hishimonus phycitis.',
        '   - Heterostyly is common; long-styled flowers give highest fruit set.',
        '3. Cauliflower (Brassica oleracea var. botrytis, 2n=18):',
        '   - Curd blanching protects curds from yellowing.',
        '   - Sporophytic self-incompatibility (SSI) is utilized in F1 hybrid production.',
      ],
    },
    {
      title: 'Cucurbits, Bulb & Root Vegetables High-Yield Sheet',
      description:
        'Sex modification with GA3/Ethrel/Silver Nitrate, isolation distances for foundation & certified seed, and storage disorders in Onion & Garlic.',
      subject_slug: 'olericulture',
      category: 'cheatsheet',
      exam_tag: 'M.Sc. Entrance',
      year: 2025,
      is_popular: 0,
      download_count: 244,
      fileName: 'olericulture-cucurbits-bulb-sheet.pdf',
      pdfLines: [
        '1. Sex Expression in Cucurbits:',
        '   - Ethrel / Ethephon (100-250 ppm) promotes pistillate (female) flowers.',
        '   - GA3 (1500-2000 ppm) & Silver Nitrate induce staminate flowers in gynoecious cucumber.',
        '2. Onion (Allium cepa, 2n=16): Pungency due to Allyl propyl disulphide.',
        '   - Sprouting in storage controlled by Maleic Hydrazide (MH 2500 ppm) pre-harvest spray.',
        '3. Isolation Distance: Cross-pollinated Onion/Cabbage = 1000m (FS) / 500m (CS).',
      ],
    },
    {
      title: 'Commercial Cut Flowers & Protected Cultivation',
      description:
        'Complete notes on Rose, Carnation, Chrysanthemum, Gladiolus, and Gerbera covering pinching, disbudding, photoperiodism, and pulsing solutions.',
      subject_slug: 'floriculture',
      category: 'notes',
      exam_tag: 'ICAR AIEEA PG',
      year: 2026,
      is_popular: 1,
      download_count: 298,
      fileName: 'floriculture-cut-flowers-notes.pdf',
      pdfLines: [
        '1. Rose (Rosa hybrida, 2n=14, 28):',
        '   - Rootstocks: Rosa indica var. odorata (North India), Rosa multiflora (South India).',
        '   - Bent neck is a major post-harvest physiological disorder.',
        '2. Chrysanthemum (Dendranthema grandiflora): Quantitative short-day plant (SDP).',
        '   - Pinching and disbudding are key operations for standard blooms.',
        '3. Carnation (Dianthus caryophyllus): Calyx splitting prevented by rubber banding & boron.',
        '   - Silver Thiosulphate (STS) blocks ethylene action and extends vase life.',
      ],
    },
    {
      title: 'Principles of Landscaping & Historic Garden Styles',
      description:
        'Comparative chart of Mughal (Formal), Japanese (Informal), and English gardens, famous Indian botanical gardens, and turfgrass species.',
      subject_slug: 'floriculture',
      category: 'ebook',
      exam_tag: 'ICAR JRF',
      year: 2025,
      is_popular: 0,
      download_count: 210,
      fileName: 'floriculture-landscaping-gardens.pdf',
      pdfLines: [
        '1. Mughal Gardens: Symmetrical, char-bagh layout, running water, baradari, cypress.',
        '   - Examples: Shalimar Bagh (Srinagar), Pinjore Garden (Haryana), Taj Mahal.',
        '2. Japanese Gardens: Informal, asymmetry, stone lanterns, water basins, zen elements.',
        '3. English Gardens: Informal, herbaceous borders, rockery, rolling lawns.',
        '4. Lawn Grasses: Cynodon dactylon (Doob grass), Zoysia japonica (Korean grass).',
      ],
    },
    {
      title: 'Major & Seed Spices: Active Principles & Processing',
      description:
        'Black pepper, Cardamom, Turmeric, Ginger, Cumin, Fennel & Coriander varieties from IISR Kozhikode and NRCSS Ajmer, curing, and oleoresin extraction.',
      subject_slug: 'spices-plantation',
      category: 'notes',
      exam_tag: 'ICAR AIEEA PG',
      year: 2026,
      is_popular: 1,
      download_count: 342,
      fileName: 'spices-active-principles-notes.pdf',
      pdfLines: [
        '1. Black Pepper (Piper nigrum, 2n=52): King of Spices. Active compound: Piperine.',
        '   - Panniyur-1 is the first hybrid black pepper (Uthirankotta x Cheriyakaniyakadan).',
        '2. Cardamom (Elettaria cardamomum, 2n=48): Queen of Spices. Propagated via suckers/TC.',
        '3. Turmeric (Curcuma longa, 2n=63): Curcumin (yellow pigment). Curing by boiling & drying.',
        '4. Ginger (Zingiber officinale, 2n=22): Pungency by Gingerol; aroma by Zingiberene.',
        '5. Institutes: IISR (Kozhikode, Kerala); NRC on Seed Spices (Ajmer, Rajasthan).',
      ],
    },
    {
      title: 'Plantation Crops: Coconut, Tea, Coffee & Cashew',
      description:
        'Diagnostic guide covering WCT & DxT coconut hybrids, tea pruning/CTC processing, Arabica vs Robusta coffee, and softwood grafting in cashew.',
      subject_slug: 'spices-plantation',
      category: 'notes',
      exam_tag: 'ICAR JRF',
      year: 2025,
      is_popular: 0,
      download_count: 267,
      fileName: 'plantation-crops-master-notes.pdf',
      pdfLines: [
        '1. Coconut (Cocos nucifera, 2n=32):',
        '   - Chandra Sankara (COD x WCT) and Kerasankara (WCT x COD) are high-yielding hybrids.',
        '   - Root (wilt) disease is caused by Phytoplasma, vector: Stephanitis typica.',
        '2. Tea (Camellia sinensis, 2n=30): Assam & China types. Plucked: Two leaves and a bud.',
        '3. Coffee: Coffea arabica (2n=44, tetraploid, self-fertile) vs C. canephora (2n=22, diploid).',
        '4. Cashew (Anacardium occidentale, 2n=42): Propagated commercially by softwood grafting.',
      ],
    },
    {
      title: 'ICAR AIEEA PG Horticulture Solved PYQ Paper (2024)',
      description:
        'Memory-based & official question paper with step-by-step explanations across Pomology, Olericulture, Floriculture, Spices & General Agriculture.',
      subject_slug: 'pomology',
      category: 'pyq',
      exam_tag: 'ICAR AIEEA PG',
      year: 2024,
      is_popular: 1,
      download_count: 684,
      fileName: 'icar-aieea-pg-horticulture-pyq-2024.pdf',
      pdfLines: [
        'ICAR AIEEA PG Horticulture 2024 - Key Questions & Solutions:',
        'Q1. Chromosome number of cultivated mango (Mangifera indica)? Ans: 2n = 40.',
        'Q2. Which mango hybrid is resistant to spongy tissue? Ans: Ratna & Arka Puneet.',
        'Q3. Causal agent of citrus greening? Ans: Candidatus Liberibacter asiaticus.',
        'Q4. Pungency in chilli is due to? Ans: Capsaicin (C18H27NO3).',
        'Q5. National Research Centre for Banana (NRCB) is located at? Ans: Tiruchirappalli, TN.',
      ],
    },
    {
      title: 'ICAR AIEEA PG Horticulture Solved PYQ Paper (2023)',
      description:
        'Complete 2023 ICAR JRF/PG Horticulture question bank sorted topic-wise with ICAR answer key verification and explanatory notes by Harsh Kumar.',
      subject_slug: 'olericulture',
      category: 'pyq',
      exam_tag: 'ICAR AIEEA PG',
      year: 2023,
      is_popular: 1,
      download_count: 540,
      fileName: 'icar-aieea-pg-horticulture-pyq-2023.pdf',
      pdfLines: [
        'ICAR AIEEA PG Horticulture 2023 - Key Questions & Solutions:',
        'Q1. First F1 hybrid of tomato developed in India? Ans: Pusa Ruby (check) / Karnataka F1.',
        'Q2. Pusa Snowball K-1 is a variety of? Ans: Late group Cauliflower (black rot resistant).',
        'Q3. Edible part of Knol-khol (Brassica oleracea var. gongylodes)? Ans: Swollen stem.',
        'Q4. Rose rootstock commonly used in North Indian plains? Ans: Rosa indica var. odorata.',
        'Q5. First hybrid of Black Pepper? Ans: Panniyur-1.',
      ],
    },
    {
      title: 'ICAR JRF Horticulture PYQ Compendium (2022 & 2021)',
      description:
        'Combined 2021-2022 ICAR JRF Horticulture papers focusing on breeding, post-harvest technology, floriculture, and plantation crops.',
      subject_slug: 'floriculture',
      category: 'pyq',
      exam_tag: 'ICAR JRF',
      year: 2022,
      is_popular: 0,
      download_count: 391,
      fileName: 'icar-jrf-horticulture-pyq-2021-2022.pdf',
      pdfLines: [
        'ICAR JRF Horticulture 2021-2022 - Highlight Questions:',
        'Q1. Calyx splitting is a serious disorder in? Ans: Carnation.',
        'Q2. Which chemical is used for pulsing of gladiolus spikes? Ans: Sucrose + 8-HQC.',
        'Q3. Queen of Spices refers to? Ans: Small Cardamom (Elettaria cardamomum).',
        'Q4. Commercial propagation method of Cashew? Ans: Softwood grafting.',
        'Q5. Meadow orcharding in Guava was standardized at? Ans: CISH, Lucknow.',
      ],
    },
  ];

  for (const r of resourcesData) {
    const filePath = path.join(UPLOAD_ROOT, r.fileName);
    const pdfBuffer = buildPdfBuffer(
      r.title,
      `Subject: ${r.subject_slug.toUpperCase()} | Exam: ${r.exam_tag} | Year: ${r.year}`,
      r.pdfLines
    );
    fs.writeFileSync(filePath, pdfBuffer);

    execute(
      `INSERT INTO resources (
        title, description, subject_id, category, exam_tag, year,
        file_name, original_name, file_path, file_size, mime_type,
        download_count, view_count, is_popular, uploaded_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'application/pdf', ?, ?, ?, ?)`,
      [
        r.title,
        r.description,
        subjectMap[r.subject_slug],
        r.category,
        r.exam_tag,
        r.year,
        r.fileName,
        r.fileName,
        r.fileName,
        pdfBuffer.length,
        r.download_count,
        Math.round(r.download_count * 1.4),
        r.is_popular,
        admin.id,
      ],
      { persist: false }
    );
  }

  // 4. Seed 24 Authentic ICAR AIEEA PG Horticulture MCQs
  const mcqsData = [
    // Pomology (6)
    {
      subject_slug: 'pomology',
      question: 'Which mango hybrid developed at IARI New Delhi is a cross of Dashehari x Neelum and is specifically recommended for High-Density Planting (1600 plants/ha)?',
      option_a: 'Mallika',
      option_b: 'Amrapali',
      option_c: 'Ratna',
      option_d: 'Sindhu',
      correct_option: 'B',
      explanation: 'Amrapali (Dashehari x Neelum) is a dwarf, regular-bearing mango hybrid ideal for HDP at 2.5m x 2.5m spacing (1600 plants/ha). Mallika is Neelum x Dashehari.',
      difficulty: 'Easy',
      exam_reference: 'ICAR AIEEA PG 2024',
    },
    {
      subject_slug: 'pomology',
      question: 'Spongy tissue, a serious physiological disorder of Alphonso mango, is primarily associated with:',
      option_a: 'Boron deficiency during fruit set',
      option_b: 'Convective heat flux and high soil temperature',
      option_c: 'Ethylene toxicity from brick kilns',
      option_d: 'Zinc deficiency in alkaline soils',
      correct_option: 'B',
      explanation: 'Spongy tissue in Alphonso mango is caused by convective heat rising from soil and solar radiation raising fruit pulp temperature, inactivating ripening enzymes.',
      difficulty: 'Medium',
      exam_reference: 'ICAR JRF 2023',
    },
    {
      subject_slug: 'pomology',
      question: 'Which clonal apple rootstock is semi-dwarfing and resistant to woolly apple aphid (Eriosoma lanigerum)?',
      option_a: 'M-9',
      option_b: 'M-27',
      option_c: 'MM-106',
      option_d: 'Crab apple',
      correct_option: 'C',
      explanation: 'The Malling-Merton (MM) series (e.g., MM-106, MM-111) was bred specifically for resistance to woolly apple aphid. MM-106 is semi-dwarfing.',
      difficulty: 'Medium',
      exam_reference: 'ICAR AIEEA PG 2022',
    },
    {
      subject_slug: 'pomology',
      question: 'Meadow orcharding (ultra-high-density planting at 2.0m x 1.0m) in Guava was standardized in India by:',
      option_a: 'IIHR, Bengaluru',
      option_b: 'CISH, Lucknow',
      option_c: 'NRCB, Tiruchirappalli',
      option_d: 'IARI, New Delhi',
      correct_option: 'B',
      explanation: 'Central Institute for Subtropical Horticulture (CISH), Lucknow developed the Meadow Orchard System for guava accommodating 5000 plants/ha.',
      difficulty: 'Medium',
      exam_reference: 'ICAR AIEEA PG 2024',
    },
    {
      subject_slug: 'pomology',
      question: 'Hen and Chicken disorder in Grapes is caused by the deficiency of:',
      option_a: 'Calcium',
      option_b: 'Zinc',
      option_c: 'Boron',
      option_d: 'Molybdenum',
      correct_option: 'C',
      explanation: 'Boron deficiency impairs pollen germination and fertilization in grapes, resulting in small shot berries alongside normal berries (Hen and Chicken disorder).',
      difficulty: 'Easy',
      exam_reference: 'ICAR JRF 2021',
    },
    {
      subject_slug: 'pomology',
      question: 'What is the somatic chromosome number (2n) of cultivated Citrus species?',
      option_a: '2n = 14',
      option_b: '2n = 18',
      option_c: '2n = 22',
      option_d: '2n = 40',
      correct_option: 'B',
      explanation: 'Almost all cultivated Citrus species (sweet orange, mandarin, acid lime, lemon) are diploid with 2n = 2x = 18.',
      difficulty: 'Easy',
      exam_reference: 'M.Sc. Horticulture',
    },

    // Olericulture (6)
    {
      subject_slug: 'olericulture',
      question: 'At what temperature range is lycopene synthesis maximum in ripening Tomato fruits?',
      option_a: '10 - 15 °C',
      option_b: '21 - 24 °C',
      option_c: '32 - 36 °C',
      option_d: 'Below 8 °C',
      correct_option: 'B',
      explanation: 'Lycopene pigment synthesis in tomato peaks between 21 °C and 24 °C and is inhibited above 30 °C.',
      difficulty: 'Easy',
      exam_reference: 'ICAR AIEEA PG 2024',
    },
    {
      subject_slug: 'olericulture',
      question: 'Whiptail physiological disorder of Cauliflower is caused by the deficiency of:',
      option_a: 'Boron',
      option_b: 'Molybdenum',
      option_c: 'Manganese',
      option_d: 'Calcium',
      correct_option: 'B',
      explanation: 'Whiptail in cauliflower occurs in acidic soils (pH < 5.5) where Molybdenum becomes unavailable, leading to narrow, strap-like leaf blades.',
      difficulty: 'Easy',
      exam_reference: 'ICAR AIEEA PG 2023',
    },
    {
      subject_slug: 'olericulture',
      question: 'Which chemical is applied to gynoecious cucumber lines to induce staminate (male) flowers for seed multiplication?',
      option_a: 'Ethephon (Ethrel)',
      option_b: 'Maleic Hydrazide (MH)',
      option_c: 'Silver Nitrate / GA3',
      option_d: 'CCC (Cycocel)',
      correct_option: 'C',
      explanation: 'Silver nitrate (AgNO3) or GA3 (1500-2000 ppm) inhibits ethylene action and induces male flowers on gynoecious cucumber lines.',
      difficulty: 'Hard',
      exam_reference: 'ICAR JRF 2023',
    },
    {
      subject_slug: 'olericulture',
      question: 'Which chemical is sprayed pre-harvest on Onion crops to inhibit sprouting during storage?',
      option_a: 'NAA 50 ppm',
      option_b: 'Maleic Hydrazide (MH) 2500 ppm',
      option_c: '2,4-D 10 ppm',
      option_d: 'Kinetin 100 ppm',
      correct_option: 'B',
      explanation: 'Maleic Hydrazide (MH) at 2000-2500 ppm sprayed 15 days before harvesting checks sprouting in stored onions.',
      difficulty: 'Medium',
      exam_reference: 'ICAR AIEEA PG 2022',
    },
    {
      subject_slug: 'olericulture',
      question: 'The triple-disease-resistant tomato F1 hybrid (resistant to ToLCV, Bacterial Wilt, and Early Blight) released by IIHR is:',
      option_a: 'Arka Vikas',
      option_b: 'Arka Rakshak',
      option_c: 'Pusa Sheet',
      option_d: 'Kashi Vishesh',
      correct_option: 'B',
      explanation: 'Arka Rakshak is a high-yielding F1 tomato hybrid from IIHR, Bengaluru with triple resistance to Tomato Leaf Curl Virus, bacterial wilt, and early blight.',
      difficulty: 'Medium',
      exam_reference: 'ICAR AIEEA PG 2024',
    },
    {
      subject_slug: 'olericulture',
      question: 'Little leaf of Brinjal is caused by Phytoplasma and transmitted in the field by:',
      option_a: 'Whitefly (Bemisia tabaci)',
      option_b: 'Aphid (Myzus persicae)',
      option_c: 'Leafhopper (Hishimonus phycitis)',
      option_d: 'Thrips (Thrips tabaci)',
      correct_option: 'C',
      explanation: 'Little leaf of brinjal is caused by a phytoplasma transmitted by the leafhopper vector Hishimonus phycitis (Cestius phycitis).',
      difficulty: 'Medium',
      exam_reference: 'ICAR JRF 2022',
    },

    // Floriculture & Landscaping (6)
    {
      subject_slug: 'floriculture',
      question: 'Which rose rootstock is most commonly preferred for budding commercial Hybrid Tea roses in North Indian plains?',
      option_a: 'Rosa multiflora',
      option_b: 'Rosa indica var. odorata',
      option_c: 'Rosa canina',
      option_d: 'Rosa rugosa',
      correct_option: 'B',
      explanation: 'Rosa indica var. odorata (Edward rose/desi rose rootstock) is hardy, thornless, and tolerant to powdery mildew and alkaline soils in North India; R. multiflora is preferred in South India.',
      difficulty: 'Medium',
      exam_reference: 'ICAR AIEEA PG 2023',
    },
    {
      subject_slug: 'floriculture',
      question: 'Calyx splitting is a major physiological disorder affecting the marketable quality of:',
      option_a: 'Gladiolus',
      option_b: 'Carnation',
      option_c: 'Chrysanthemum',
      option_d: 'Gerbera',
      correct_option: 'B',
      explanation: 'Calyx splitting in Carnation (Dianthus caryophyllus) occurs due to sudden temperature fluctuations, high nitrogen, or boron deficiency, causing petals to protrude unevenly.',
      difficulty: 'Easy',
      exam_reference: 'ICAR AIEEA PG 2024',
    },
    {
      subject_slug: 'floriculture',
      question: 'Silver Thiosulphate (STS) is widely used in pulsing solutions of cut flowers primarily to:',
      option_a: 'Increase petal anthocyanin colour',
      option_b: 'Block ethylene receptors and delay senescence',
      option_c: 'Promote root initiation in stems',
      option_d: 'Prevent stem bending in gerbera only',
      correct_option: 'B',
      explanation: 'Silver ions in STS act as a potent anti-ethylene agent that binds to ethylene receptors, dramatically extending vase life in ethylene-sensitive flowers like carnation.',
      difficulty: 'Medium',
      exam_reference: 'ICAR JRF 2022',
    },
    {
      subject_slug: 'floriculture',
      question: 'Char-bagh layout, symmetrical water channels, baradari, and cypress avenues are signature features of which garden style?',
      option_a: 'English Garden',
      option_b: 'Japanese Garden',
      option_c: 'Mughal Garden',
      option_d: 'Italian Renaissance Garden',
      correct_option: 'C',
      explanation: 'Mughal gardens are formal symmetrical gardens built around the four-quartered Char-bagh plan with running water, fountains, baradaris, and cypress trees.',
      difficulty: 'Easy',
      exam_reference: 'M.Sc. Horticulture',
    },
    {
      subject_slug: 'floriculture',
      question: 'Regarding photoperiodic response, standard Chrysanthemum is classified as a:',
      option_a: 'Day-neutral plant',
      option_b: 'Long-day plant',
      option_c: 'Short-day plant',
      option_d: 'Intermediate-day plant',
      correct_option: 'C',
      explanation: 'Chrysanthemum initiates flower buds under short-day (long-night) conditions, allowing year-round greenhouse production via blackout curtains and night-break lighting.',
      difficulty: 'Easy',
      exam_reference: 'ICAR AIEEA PG 2023',
    },
    {
      subject_slug: 'floriculture',
      question: 'Commercial propagation of Gladiolus is carried out primarily through:',
      option_a: 'Tubers',
      option_b: 'Corms and Cormels',
      option_c: 'Rhizomes',
      option_d: 'Runners',
      correct_option: 'B',
      explanation: 'Gladiolus is commercially propagated by underground corms; tiny cormels (spawn) produced around the mother corm are grown to produce flowering-size corms.',
      difficulty: 'Easy',
      exam_reference: 'ICAR AIEEA PG 2021',
    },

    // Spices & Plantation Crops (6)
    {
      subject_slug: 'spices-plantation',
      question: 'Panniyur-1, the world’s first hybrid of Black Pepper (Piper nigrum), is a cross between:',
      option_a: 'Karimunda x Kalluvally',
      option_b: 'Uthirankotta x Cheriyakaniyakadan',
      option_c: 'Kottanadan x Karimunda',
      option_d: 'Balankotta x Panniyur-2',
      correct_option: 'B',
      explanation: 'Panniyur-1 was released by Pepper Research Station, Panniyur (KAU) from a cross between Uthirankotta (female) and Cheriyakaniyakadan (male).',
      difficulty: 'Hard',
      exam_reference: 'ICAR AIEEA PG 2023',
    },
    {
      subject_slug: 'spices-plantation',
      question: 'The ICAR-National Research Centre on Seed Spices (NRCSS) is located at:',
      option_a: 'Kozhikode, Kerala',
      option_b: 'Kasaragod, Kerala',
      option_c: 'Tabiji, Ajmer (Rajasthan)',
      option_d: 'Puttur, Karnataka',
      correct_option: 'C',
      explanation: 'ICAR-NRCSS is located at Tabiji, Ajmer (Rajasthan). IISR is at Kozhikode, CPCRI at Kasaragod, and DCR (Cashew) at Puttur.',
      difficulty: 'Easy',
      exam_reference: 'ICAR AIEEA PG 2024',
    },
    {
      subject_slug: 'spices-plantation',
      question: 'Which active alkaloid is responsible for the characteristic pungency of Black Pepper?',
      option_a: 'Curcumin',
      option_b: 'Piperine',
      option_c: 'Eugenol',
      option_d: 'Gingerol',
      correct_option: 'B',
      explanation: 'Piperine provides pungency in black pepper, whereas volatile essential oils (pinene, sabinene, limonene) contribute its aroma.',
      difficulty: 'Easy',
      exam_reference: 'M.Sc. Horticulture',
    },
    {
      subject_slug: 'spices-plantation',
      question: 'Root (wilt) disease of Coconut is caused by Phytoplasma and transmitted by:',
      option_a: 'Rhinoceros beetle (Oryctes rhinoceros)',
      option_b: 'Lacewing bug (Stephanitis typica)',
      option_c: 'Red palm weevil',
      option_d: 'Eriophyid mite',
      correct_option: 'B',
      explanation: 'Coconut root (wilt) phytoplasma is transmitted by the lacewing bug Stephanitis typica and plant hopper Proutista moesta.',
      difficulty: 'Medium',
      exam_reference: 'ICAR JRF 2023',
    },
    {
      subject_slug: 'spices-plantation',
      question: 'Commercially, Cashew (Anacardium occidentale) is propagated in India predominantly by:',
      option_a: 'Air layering',
      option_b: 'Softwood grafting',
      option_c: 'T-budding',
      option_d: 'Hardwood stem cuttings',
      correct_option: 'B',
      explanation: 'Softwood grafting on 45-60 day old rootstock seedlings gives >85% success and is the standard commercial propagation method recommended by ICAR-DCR, Puttur.',
      difficulty: 'Easy',
      exam_reference: 'ICAR JRF 2022',
    },
    {
      subject_slug: 'spices-plantation',
      question: 'Coffea arabica differs from Coffea canephora (Robusta) primarily in being:',
      option_a: 'Diploid (2n=22) and self-incompatible',
      option_b: 'Allotetraploid (2n=44) and self-fertile',
      option_c: 'Hexaploid (2n=66) and wind-pollinated',
      option_d: 'Triploid (2n=33) and seedless',
      correct_option: 'B',
      explanation: 'Coffea arabica is an allotetraploid (2n=4x=44) and self-fertile species producing superior quality coffee, while C. canephora (Robusta) is diploid (2n=22) and cross-pollinated.',
      difficulty: 'Hard',
      exam_reference: 'ICAR AIEEA PG 2024',
    },
  ];

  const insertedMcqs = [];
  for (const q of mcqsData) {
    const res = execute(
      `INSERT INTO mcqs (
        subject_id, question, option_a, option_b, option_c, option_d,
        correct_option, explanation, difficulty, exam_reference, is_daily
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      [
        subjectMap[q.subject_slug],
        q.question,
        q.option_a,
        q.option_b,
        q.option_c,
        q.option_d,
        q.correct_option,
        q.explanation,
        q.difficulty,
        q.exam_reference,
      ],
      { persist: false }
    );
    insertedMcqs.push({ id: res.lastInsertRowid, subject_slug: q.subject_slug });
  }

  // 5. Seed Mock Tests
  const mockTestsData = [
    {
      title: 'ICAR AIEEA PG Full Horticulture Grand Mock Test #01',
      description:
        'Balanced full-syllabus test covering Pomology, Olericulture, Floriculture & Landscaping, and Spices & Plantation Crops with ICAR +4 / -1 negative marking.',
      subject_id: null,
      exam_type: 'ICAR AIEEA PG Horticulture',
      duration_minutes: 25,
      mcqFilter: () => insertedMcqs,
    },
    {
      title: 'Pomology & Olericulture High-Yield Sprint',
      description:
        'Focused practice test on Fruit Science & Vegetable Science: rootstocks, physiological disorders, sex modification, and hybrid varieties.',
      subject_id: subjectMap.pomology,
      exam_type: 'ICAR JRF / PG',
      duration_minutes: 15,
      mcqFilter: () => insertedMcqs.filter((m) => m.subject_slug === 'pomology' || m.subject_slug === 'olericulture'),
    },
    {
      title: 'Floriculture, Landscaping & Spices Rapid Mock',
      description:
        'Score-booster test on cut flower physiology, historic garden styles, seed spices, and plantation crop breeding.',
      subject_id: subjectMap.floriculture,
      exam_type: 'ICAR JRF / M.Sc. Entrance',
      duration_minutes: 15,
      mcqFilter: () =>
        insertedMcqs.filter((m) => m.subject_slug === 'floriculture' || m.subject_slug === 'spices-plantation'),
    },
  ];

  for (const mt of mockTestsData) {
    const res = execute(
      `INSERT INTO mock_tests (
        title, description, subject_id, exam_type, duration_minutes,
        marks_per_question, negative_marks, is_published
      ) VALUES (?, ?, ?, ?, ?, 4, 1, 1)`,
      [mt.title, mt.description, mt.subject_id, mt.exam_type, mt.duration_minutes],
      { persist: false }
    );
    const chosen = mt.mcqFilter();
    chosen.forEach((m, idx) => {
      execute(
        'INSERT INTO mock_test_questions (mock_test_id, mcq_id, question_order) VALUES (?, ?, ?)',
        [res.lastInsertRowid, m.id, idx + 1],
        { persist: false }
      );
    });
  }

  // 6. Seed Announcements
  const announcementsData = [
    {
      title: 'ICAR AIEEA PG Horticulture 2026 Rapid Revision Batch & New Notes Live!',
      body: 'Harsh Kumar has uploaded updated Pomology, Olericulture, Floriculture, and Spices PDF revision notes along with 2021–2024 solved PYQs. Start practicing with the Grand Mock Test #01 today.',
      badge: 'Important',
      is_pinned: 1,
    },
    {
      title: 'Weekly Mock Test Series Schedule — Every Sunday 10:00 AM',
      body: 'New subject-wise & full-length ICAR JRF Horticulture mock tests (+4/-1 pattern) are published weekly. Register your student account to save scorecards and track accuracy.',
      badge: 'Mock Series',
      is_pinned: 1,
    },
    {
      title: 'Physiological Disorders & Rootstocks One-Page Cheat Sheets Added',
      body: 'Download the newly curated one-page matrix of physiological disorders in fruits & vegetables and apple/citrus/rose rootstocks from the Study Materials section.',
      badge: 'New Notes',
      is_pinned: 0,
    },
  ];

  for (const a of announcementsData) {
    execute(
      'INSERT INTO announcements (title, body, badge, is_pinned) VALUES (?, ?, ?, ?)',
      [a.title, a.body, a.badge, a.is_pinned],
      { persist: false }
    );
  }

  // 7. Seed a welcome contact message for Admin demo
  execute(
    `INSERT INTO contact_messages (name, email, subject, message, status)
     VALUES (?, ?, ?, ?, 'unread')`,
    [
      'Priya Verma',
      'priya.horti@example.com',
      'Request for Post-Harvest Technology Notes',
      'Hello Harsh Sir! Thank you for the Pomology and Olericulture notes. Could you please upload a PDF on Fruit & Vegetable Preservation (FSSAI standards & Canning)?',
    ],
    { persist: false }
  );

  saveDatabase();
}

if (require.main === module) {
  seedIfNeeded({ force: true })
    .then(() => {
      const counts = queryAll(
        "SELECT 'subjects' AS t, COUNT(*) AS c FROM subjects UNION ALL SELECT 'resources', COUNT(*) FROM resources UNION ALL SELECT 'mcqs', COUNT(*) FROM mcqs UNION ALL SELECT 'mock_tests', COUNT(*) FROM mock_tests"
      );
      console.log('Udyan Vigyan database seeded successfully:', counts);
      process.exit(0);
    })
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}

module.exports = { seedIfNeeded };
