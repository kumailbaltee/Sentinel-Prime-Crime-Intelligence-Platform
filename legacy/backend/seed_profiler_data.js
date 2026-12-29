/**
 * seed_profiler_data.js
 * 
 * Generates random offender data for the Criminal Behavior Profiler module.
 * - Creates crime records
 * - Creates offenders with risk scores, aliases, and modus operandi
 * - Links offenders to crimes (some shared, so network graph shows associates)
 * - Creates timeline entries for each offender
 * 
 * Usage: node seed_profiler_data.js
 */

const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: process.env.DB_PORT || 5432,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
});

// ─── Helper Data ──────────────────────────────────────────────────────────────

const firstNames = [
  'Tariq', 'Bilal', 'Kamran', 'Saeed', 'Faisal', 'Nadeem', 'Zubair', 'Waqas',
  'Irfan', 'Shahid', 'Usman', 'Aamir', 'Rashid', 'Hamza', 'Imran', 'Yasir',
  'Junaid', 'Asif', 'Khalid', 'Naveed'
];

const lastNames = [
  'Khan', 'Ahmed', 'Malik', 'Hussain', 'Raza', 'Shah', 'Butt', 'Awan',
  'Iqbal', 'Chaudhry', 'Siddiqui', 'Qureshi', 'Mirza', 'Baig', 'Ali'
];

const genders = ['Male', 'Male', 'Male', 'Female']; // Weighted towards Male for realism

const crimeTypes = [
  'Robbery', 'Theft', 'Assault', 'Burglary', 'Drug Trafficking',
  'Fraud', 'Kidnapping', 'Extortion', 'Murder', 'Cybercrime',
  'Money Laundering', 'Vehicle Theft', 'Armed Robbery', 'Smuggling'
];

const districts = [
  'Lahore', 'Karachi Central', 'Islamabad', 'Rawalpindi', 'Faisalabad',
  'Multan', 'Peshawar', 'Quetta', 'Hyderabad', 'Sialkot'
];

const statuses = ['active', 'active', 'active', 'incarcerated', 'fugitive']; // Weighted

const modusOperandi = [
  'Targets high-value residential areas during nighttime. Uses lock-picking tools and avoids security cameras.',
  'Operates in organized groups of 3-4 individuals. Uses stolen vehicles for getaway. Known to carry firearms.',
  'Social engineering specialist. Creates fake identities and targets elderly victims through phone scams.',
  'Drug distribution through encrypted messaging platforms. Uses multiple SIM cards and safe houses.',
  'Lone wolf operator targeting ATMs and convenience stores. Known to wear disguises and use replica weapons.',
  'Cyber specialist who conducts phishing attacks on financial institutions. Launders money through cryptocurrency.',
  'Street-level enforcer involved in extortion of local businesses. Has known gang affiliations.',
  'Operates a smuggling ring across provincial borders. Uses modified commercial vehicles for transport.',
  'Identity theft specialist. Clones credit cards and creates forged documents for illegal transactions.',
  'Involved in vehicle theft ring. Steals high-end vehicles and ships them across borders for resale.'
];

const aliasNames = [
  'The Shadow', 'Cobra', 'Iron Fist', 'Ghost', 'Spider', 'The Fox',
  'Black Hawk', 'Phantom', 'Viper', 'The Wolf', 'Scorpion', 'Eagle Eye',
  'The Snake', 'Bulldog', 'Jackal', 'Lion Heart', 'Storm', 'Blade',
  'The Butcher', 'Hammer'
];

// ─── Random Helpers ───────────────────────────────────────────────────────────

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const randInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
const randDate = (startYear, endYear) => {
  const start = new Date(startYear, 0, 1).getTime();
  const end = new Date(endYear, 11, 31).getTime();
  return new Date(start + Math.random() * (end - start));
};
const generateCNIC = () => {
  const area = randInt(10000, 99999);
  const serial = randInt(1000000, 9999999);
  const check = randInt(0, 9);
  return `${area}-${serial}-${check}`;
};

// ─── Main Seeder ──────────────────────────────────────────────────────────────

async function seed() {
  const client = await pool.connect();
  
  try {
    console.log('🌱 Starting Criminal Behavior Profiler data seeding...\n');

    // Step 0: Get the first admin user to use as registered_by
    const adminRes = await client.query(`SELECT id FROM users WHERE role = 'admin' LIMIT 1`);
    const registeredBy = adminRes.rows.length > 0 ? adminRes.rows[0].id : 1;
    console.log(`   Using user ID ${registeredBy} as registered_by for all offenders.`);

    // Step 1: Create 15 crime records
    console.log('\n📋 Creating crime records...');
    const crimeIds = [];
    for (let i = 0; i < 15; i++) {
      const crimeType = pick(crimeTypes);
      const district = pick(districts);
      const crimeDate = randDate(2023, 2026);
      const description = `${crimeType} incident reported in ${district} district.`;

      const res = await client.query(`
        INSERT INTO crime_records (crime_type, district, date, description, status, registered_by)
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING id
      `, [crimeType, district, crimeDate, description, pick(['open', 'closed', 'under_investigation']), registeredBy]);
      
      crimeIds.push(res.rows[0].id);
      console.log(`   ✅ Crime #${res.rows[0].id}: ${crimeType} in ${district}`);
    }

    // Step 2: Create 12 offenders with varied risk scores
    console.log('\n👤 Creating offender profiles...');
    const offenderIds = [];
    const offenderData = [];

    for (let i = 0; i < 12; i++) {
      const fullName = `${pick(firstNames)} ${pick(lastNames)}`;
      const gender = pick(genders);
      const dob = randDate(1975, 2000);
      const cnic = generateCNIC();
      const riskScore = randInt(15, 95); // Varied risk scores
      const status = pick(statuses);
      const address = `House ${randInt(1, 500)}, Street ${randInt(1, 50)}, ${pick(districts)}`;
      
      // Create 1-3 aliases for each offender
      const numAliases = randInt(1, 3);
      const selectedAliases = [];
      for (let a = 0; a < numAliases; a++) {
        selectedAliases.push(pick(aliasNames));
      }
      const aliasStr = [...new Set(selectedAliases)].join(', ');
      
      const mo = pick(modusOperandi);

      const res = await client.query(`
        INSERT INTO offenders 
          (registered_by, name, date_of_birth, gender, nationality, address, cnic, risk_score, status, aliases, modus_operandi)
        VALUES ($1, $2, $3, $4, 'Pakistani', $5, $6, $7, $8, $9, $10)
        RETURNING id, name, risk_score
      `, [registeredBy, fullName, dob, gender, address, cnic, riskScore, status, aliasStr, mo]);

      const offender = res.rows[0];
      offenderIds.push(offender.id);
      offenderData.push({ id: offender.id, name: offender.name, riskScore: offender.risk_score });
      
      const riskLabel = riskScore >= 70 ? '🔴 HIGH' : riskScore >= 40 ? '🟡 MEDIUM' : '🟢 LOW';
      console.log(`   ✅ Offender #${offender.id}: ${fullName} | Risk: ${riskScore} ${riskLabel} | Aliases: ${aliasStr}`);

      // Add registration timeline event
      await client.query(`
        INSERT INTO offender_timeline (offender_id, event_type, event_description, event_date)
        VALUES ($1, 'registration', 'Offender profile created in system', NOW() - INTERVAL '${randInt(1, 90)} days')
      `, [offender.id]);
    }

    // Step 3: Link offenders to crimes (IMPORTANT: share crimes between offenders for network graph)
    console.log('\n🔗 Linking offenders to crimes (creating associate networks)...');
    
    // Create associate groups: groups of offenders who share crimes
    // Group 1: Offenders 0,1,2 share crimes 0,1
    // Group 2: Offenders 3,4,5 share crimes 3,4
    // Group 3: Offenders 6,7 share crime 6
    // Others get individual crimes
    
    const linkCrime = async (offenderId, crimeId, role) => {
      await client.query(`
        INSERT INTO offender_crime_links (offender_id, crime_record_id, role)
        VALUES ($1, $2, $3)
        ON CONFLICT DO NOTHING
      `, [offenderId, crimeId, role]);
    };

    // Group 1 - 3 associates sharing 2 crimes
    if (offenderIds.length >= 3 && crimeIds.length >= 3) {
      await linkCrime(offenderIds[0], crimeIds[0], 'suspect');
      await linkCrime(offenderIds[1], crimeIds[0], 'accomplice');
      await linkCrime(offenderIds[2], crimeIds[0], 'suspect');
      await linkCrime(offenderIds[0], crimeIds[1], 'suspect');
      await linkCrime(offenderIds[1], crimeIds[1], 'accomplice');
      await linkCrime(offenderIds[0], crimeIds[2], 'suspect');
      await linkCrime(offenderIds[2], crimeIds[2], 'accomplice');
      console.log(`   🕸️ Network Group 1: ${offenderData[0].name}, ${offenderData[1].name}, ${offenderData[2].name}`);
    }

    // Group 2 - 3 associates sharing 2 crimes
    if (offenderIds.length >= 6 && crimeIds.length >= 6) {
      await linkCrime(offenderIds[3], crimeIds[3], 'suspect');
      await linkCrime(offenderIds[4], crimeIds[3], 'accomplice');
      await linkCrime(offenderIds[5], crimeIds[3], 'suspect');
      await linkCrime(offenderIds[3], crimeIds[4], 'suspect');
      await linkCrime(offenderIds[4], crimeIds[4], 'accomplice');
      await linkCrime(offenderIds[5], crimeIds[5], 'suspect');
      await linkCrime(offenderIds[4], crimeIds[5], 'accomplice');
      console.log(`   🕸️ Network Group 2: ${offenderData[3].name}, ${offenderData[4].name}, ${offenderData[5].name}`);
    }

    // Group 3 - 2 associates sharing 1 crime
    if (offenderIds.length >= 8 && crimeIds.length >= 8) {
      await linkCrime(offenderIds[6], crimeIds[6], 'suspect');
      await linkCrime(offenderIds[7], crimeIds[6], 'accomplice');
      await linkCrime(offenderIds[6], crimeIds[7], 'suspect');
      console.log(`   🕸️ Network Group 3: ${offenderData[6].name}, ${offenderData[7].name}`);
    }

    // Remaining offenders get individual crimes
    for (let i = 8; i < offenderIds.length && i + 1 < crimeIds.length; i++) {
      await linkCrime(offenderIds[i], crimeIds[i + 1], 'suspect');
      // Also give them an extra random crime
      const randomCrime = crimeIds[randInt(8, crimeIds.length - 1)];
      await linkCrime(offenderIds[i], randomCrime, 'suspect');
    }
    console.log(`   ✅ All crime links created.`);

    // Step 4: Add more timeline events
    console.log('\n📅 Creating timeline events...');
    const eventTypes = [
      { type: 'arrest', desc: 'Arrested during routine patrol operation' },
      { type: 'court_hearing', desc: 'Court hearing scheduled and attended' },
      { type: 'risk_assessment', desc: 'Risk score updated after behavioral analysis' },
      { type: 'surveillance', desc: 'Added to active surveillance monitoring list' },
      { type: 'interrogation', desc: 'Interrogated regarding linked criminal activities' },
      { type: 'released', desc: 'Released from custody on bail' },
      { type: 'sighting', desc: 'Spotted in known criminal activity zone' },
    ];

    for (const offenderId of offenderIds) {
      const numEvents = randInt(2, 5);
      for (let e = 0; e < numEvents; e++) {
        const event = pick(eventTypes);
        const eventDate = randDate(2024, 2026);
        await client.query(`
          INSERT INTO offender_timeline (offender_id, event_type, event_description, event_date)
          VALUES ($1, $2, $3, $4)
        `, [offenderId, event.type, event.desc, eventDate]);
      }
    }
    console.log(`   ✅ Timeline events created for all offenders.`);

    // ─── Summary ────────────────────────────────────────────────────────────────
    console.log('\n' + '═'.repeat(60));
    console.log('🎉 SEEDING COMPLETE!');
    console.log('═'.repeat(60));
    console.log(`   📋 Crime Records Created:    15`);
    console.log(`   👤 Offenders Created:        12`);
    console.log(`   🔗 Crime Links Created:       ~20+`);
    console.log(`   📅 Timeline Events Created:   ~40+`);
    console.log(`   🕸️ Network Groups:            3 (for graph visualization)`);
    console.log('═'.repeat(60));
    console.log('\n✅ Go to Behavior Profiler → click View on any offender → see Network Graph!');
    console.log('   Offenders in the same group will show as connected nodes.\n');

  } catch (error) {
    console.error('❌ Seeding error:', error.message);
    console.error(error);
  } finally {
    client.release();
    await pool.end();
  }
}

seed();
