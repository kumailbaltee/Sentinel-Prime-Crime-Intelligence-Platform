const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: process.env.DB_PORT || 5432,
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME || 'sentinel_prime'
});

const generateRandomCase = async () => {
  try {
    // get some users for assignments
    const users = await pool.query(`SELECT id FROM users WHERE role IN ('officer', 'analyst')`);
    const officerIds = users.rows.map(u => u.id);

    // get crime records
    const crimes = await pool.query(`SELECT id, crime_type, district FROM crime_records WHERE is_deleted = false`);

    const titles = ['Armed Robbery Investigation', 'Cyber Fraud Ring', 'Kidnapping Case 045', 'Drug Trafficking Syndicate', 'Vehicle Theft Network'];
    const descriptions = ['Initial investigation into the incident reported.', 'Gathering evidence and interviewing witnesses.', 'Suspects identified, planning arrest operation.'];
    const priorities = ['low', 'medium', 'high', 'critical'];
    
    console.log('Seeding Case Data...');

    for (let i = 0; i < 15; i++) {
      const crime = crimes.rows[Math.floor(Math.random() * crimes.rows.length)];
      const officer = officerIds[Math.floor(Math.random() * officerIds.length)];
      
      const caseNumber = `LAH-2026-${String(Math.floor(Math.random() * 9999)).padStart(4, '0')}`;
      
      const res = await pool.query(`
        INSERT INTO cases (case_number, title, crime_record_id, assigned_officer_id, priority, description, status, opened_at, created_by)
        VALUES ($1, $2, $3, $4, $5, $6, 'active', NOW() - (random() * interval '30 days'), $4)
        RETURNING id
      `, [
        caseNumber, 
        titles[Math.floor(Math.random() * titles.length)], 
        crime?.id || null, 
        officer, 
        priorities[Math.floor(Math.random() * priorities.length)], 
        descriptions[Math.floor(Math.random() * descriptions.length)]
      ]);
      
      const caseId = res.rows[0].id;

      // Add Tasks
      await pool.query(`INSERT INTO case_tasks (case_id, title, priority, status) VALUES ($1, 'Interview Primary Witness', 'high', 'pending')`, [caseId]);
      await pool.query(`INSERT INTO case_tasks (case_id, title, priority, status) VALUES ($1, 'Review CCTV Footage', 'medium', 'completed')`, [caseId]);

      // Add Milestones
      await pool.query(`INSERT INTO case_milestones (case_id, title, description) VALUES ($1, 'Initial Investigation Complete', 'Gathered preliminary evidence')`, [caseId]);

      // Add Witnesses
      await pool.query(`INSERT INTO case_witnesses (case_id, name, phone, statement) VALUES ($1, 'Ali Raza', '0300-1234567', 'Saw a suspicious black car')`, [caseId]);

      // Add Timeline
      await pool.query(`INSERT INTO case_timeline (case_id, event_type, description, created_by) VALUES ($1, 'case_opened', 'Case opened automatically by seeder', $2)`, [caseId, officer]);
    }

    console.log('Case Seeding Complete!');
    process.exit(0);
  } catch (error) {
    console.error('Seeding error:', error);
    process.exit(1);
  }
};

generateRandomCase();
