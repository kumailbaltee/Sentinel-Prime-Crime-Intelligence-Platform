const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const axios = require('axios');
const FormData = require('form-data');
require('dotenv').config();

const baseURL = 'http://localhost:5000/api';
const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  console.error('JWT_SECRET must be set in the environment before running this legacy verification script.');
  process.exit(1);
}
// Use 'admin' as required by middleware (must match lower/upper case correctly)
// Wait, looking at the error: 'Access denied. Required roles: Admin, Command Staff'
// The auth routes require 'admin' in some places, let's use 'Admin' to match the error.
const token = jwt.sign({ id: 1, role: 'Admin' }, JWT_SECRET, { expiresIn: '1h' });
const headers = { 'Authorization': `Bearer ${token}` };

async function verifyAll() {
  console.log('--- STARTING VERIFICATION ---');

  // 1. Create a dummy case to attach evidence to
  let caseId = 1;

  // 6. Test Document Approvals (Fix 3)
  console.log('\\n[6] Submitting Document for Approval...');
  let approvalId;
  try {
      const submitDocRes = await axios.post(`${baseURL}/documents/submit`, { documentType: 'Case', referenceID: caseId, comments: 'Please review this case' }, { headers });
      approvalId = submitDocRes.data.document?.id;
      console.log(`✅ Document Submitted (Approval ID: ${approvalId})`, submitDocRes.status);
  } catch(e) { console.log('❌ Submit Document Error:', e.response?.data || e.message); }

  console.log('\\n[7] Getting Pending Documents...');
  try {
      const pendingRes = await axios.get(`${baseURL}/documents/pending`, { headers });
      console.log(`✅ Pending Documents Count: ${pendingRes.data.documents?.length}`);
  } catch(e) { console.log('❌ Pending Documents Error:', e.response?.data || e.message); }

  console.log('\\n[8] Approving Document...');
  try {
      const reviewRes = await axios.put(`${baseURL}/documents/${approvalId}/review`, { status: 'approved', comments: 'Looks good' }, { headers });
      console.log(`✅ Document Review Status: ${reviewRes.status}`);
      console.log(`   New Status: ${reviewRes.data.document?.status}`);
  } catch(e) { console.log('❌ Approve Document Error:', e.response?.data || e.message); }

  console.log('\\n--- VERIFICATION COMPLETE ---');
}

verifyAll();
