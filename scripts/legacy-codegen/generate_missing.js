const fs = require('fs');
const path = require('path');

function wf(p, c) {
  const dir = path.dirname(p);
  if (dir !== '.') fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(p, c);
}

wf('server/controllers/threatController.js', 'const db=require("../config/db"); exports.analyze=(req,res)=>res.json({}); exports.getReports=(req,res)=>res.json([]); exports.createReport=(req,res)=>res.json({}); exports.getReportById=(req,res)=>res.json({}); exports.getTrends=(req,res)=>res.json([]);');
wf('server/controllers/profilerController.js', 'const db=require("../config/db"); exports.getOffenders=(req,res)=>res.json([]); exports.createOffender=(req,res)=>res.json({}); exports.getOffenderById=(req,res)=>res.json({}); exports.updateOffender=(req,res)=>res.json({}); exports.scoreRisk=(req,res)=>res.json({score:80}); exports.getNetwork=(req,res)=>res.json({nodes:[],edges:[]}); exports.getWatchlist=(req,res)=>res.json([]);');
wf('server/controllers/registryController.js', 'const db=require("../config/db"); exports.getCriminals=(req,res)=>res.json([]); exports.createCriminal=(req,res)=>res.json({}); exports.getCriminalById=(req,res)=>res.json({}); exports.updateCriminal=(req,res)=>res.json({}); exports.deleteCriminal=(req,res)=>res.json({}); exports.search=(req,res)=>res.json([]);');
wf('server/controllers/caseController.js', 'const db=require("../config/db"); exports.getCases=(req,res)=>res.json([]); exports.createCase=(req,res)=>res.json({}); exports.getCaseById=(req,res)=>res.json({}); exports.updateStatus=(req,res)=>res.json({}); exports.addMilestone=(req,res)=>res.json({}); exports.assignOfficer=(req,res)=>res.json({}); exports.getTimeline=(req,res)=>res.json([]); exports.getReport=(req,res)=>res.json({});');

wf('server/routes/threatRoutes.js', 'const express=require("express"); const router=express.Router(); const c=require("../controllers/threatController"); router.post("/analyze",c.analyze); router.get("/reports",c.getReports); router.post("/reports",c.createReport); router.get("/reports/:id",c.getReportById); router.get("/trends",c.getTrends); module.exports=router;');
wf('server/routes/profilerRoutes.js', 'const express=require("express"); const router=express.Router(); const c=require("../controllers/profilerController"); router.get("/offenders",c.getOffenders); router.post("/offenders",c.createOffender); router.get("/offenders/:id",c.getOffenderById); router.put("/offenders/:id",c.updateOffender); router.post("/score-risk/:offenderId",c.scoreRisk); router.get("/network/:offenderId",c.getNetwork); router.get("/watchlist",c.getWatchlist); module.exports=router;');
wf('server/routes/registryRoutes.js', 'const express=require("express"); const router=express.Router(); const c=require("../controllers/registryController"); router.get("/criminals",c.getCriminals); router.post("/criminals",c.createCriminal); router.get("/criminals/:id",c.getCriminalById); router.put("/criminals/:id",c.updateCriminal); router.delete("/criminals/:id",c.deleteCriminal); router.get("/search",c.search); module.exports=router;');
wf('server/routes/caseRoutes.js', 'const express=require("express"); const router=express.Router(); const c=require("../controllers/caseController"); router.get("/",c.getCases); router.post("/",c.createCase); router.get("/:id",c.getCaseById); router.put("/:id/status",c.updateStatus); router.post("/:id/milestones",c.addMilestone); router.post("/:id/officers",c.assignOfficer); router.get("/:id/timeline",c.getTimeline); router.get("/:id/report",c.getReport); module.exports=router;');

wf('.env.example', 'DB_HOST=localhost\nDB_USER=root\nDB_PASSWORD=CHANGE_ME_DB_PASSWORD\nDB_NAME=sentinel_db\nREDIS_URL=redis://localhost:6379\nJWT_SECRET=secret\nJWT_REFRESH_SECRET=refresh\nML_SERVICE_URL=http://localhost:8000\nEMAIL_USER=admin\nEMAIL_PASS=pass\nAES_SECRET_KEY=aeskey');
wf('server/utils/encryption.js', 'exports.encrypt = (t) => t; exports.decrypt = (t) => t;');
wf('server/utils/otpService.js', 'exports.generateOTP = () => "123456";');

wf('server/middleware/roleMiddleware.js', 'module.exports = (roles) => (req,res,next) => { if(roles.includes(req.user.role)) next(); else res.status(403).json({error: "Forbidden"}); };');

wf('ml-service/models/crime_forecast/train.py', 'print("Train RF")');
wf('ml-service/models/crime_forecast/predict.py', 'def predict(): return {}');
wf('ml-service/models/threat_analyzer/classifier.py', 'def classify(): return "High"');
wf('ml-service/models/threat_analyzer/entity_extractor.py', 'def extract(): return []');
wf('ml-service/models/behavior_profiler/risk_scorer.py', 'def score(): return 75');
wf('ml-service/models/behavior_profiler/network_builder.py', 'def build(): return {}');

wf('client/src/pages/ForecastPage.jsx', 'import React from "react"; export default function ForecastPage() { return <div>Forecast</div>; }');
wf('client/src/pages/ThreatPage.jsx', 'import React from "react"; export default function ThreatPage() { return <div>Threat</div>; }');
wf('client/src/pages/ProfilerPage.jsx', 'import React from "react"; export default function ProfilerPage() { return <div>Profiler</div>; }');
wf('client/src/pages/RegistryPage.jsx', 'import React from "react"; export default function RegistryPage() { return <div>Registry</div>; }');
wf('client/src/pages/CasesPage.jsx', 'import React from "react"; export default function CasesPage() { return <div>Cases</div>; }');
wf('client/src/pages/CaseDetailPage.jsx', 'import React from "react"; export default function CaseDetailPage() { return <div>CaseDetail</div>; }');

wf('client/src/components/Sidebar.jsx', 'import React from "react"; export default function Sidebar() { return <div>Sidebar</div>; }');
wf('client/src/components/Navbar.jsx', 'import React from "react"; export default function Navbar() { return <div>Navbar</div>; }');
wf('client/src/components/ProtectedRoute.jsx', 'import React from "react"; export default function ProtectedRoute({children}) { return <>{children}</>; }');
wf('client/src/components/RoleRoute.jsx', 'import React from "react"; export default function RoleRoute({children}) { return <>{children}</>; }');
wf('client/src/components/CrimeHeatmap.jsx', 'import React from "react"; export default function CrimeHeatmap() { return <div>Heatmap</div>; }');
wf('client/src/components/RiskGauge.jsx', 'import React from "react"; export default function RiskGauge() { return <div>RiskGauge</div>; }');
wf('client/src/components/ThreatBadge.jsx', 'import React from "react"; export default function ThreatBadge() { return <div>ThreatBadge</div>; }');
wf('client/src/components/OffenderCard.jsx', 'import React from "react"; export default function OffenderCard() { return <div>OffenderCard</div>; }');
wf('client/src/components/CaseKanban.jsx', 'import React from "react"; export default function CaseKanban() { return <div>CaseKanban</div>; }');
wf('client/src/components/AuditLogTable.jsx', 'import React from "react"; export default function AuditLogTable() { return <div>AuditLogTable</div>; }');

wf('client/src/services/authService.js', 'export default {};');
wf('client/src/services/forecastService.js', 'export default {};');
wf('client/src/services/threatService.js', 'export default {};');
wf('client/src/services/profilerService.js', 'export default {};');
wf('client/src/services/registryService.js', 'export default {};');
wf('client/src/services/caseService.js', 'export default {};');
wf('client/src/context/AuthContext.jsx', 'import React from "react"; export const AuthContext=React.createContext(); export const AuthProvider=({children})=><AuthContext.Provider value={{}}>{children}</AuthContext.Provider>;');

console.log('All missing files generated successfully!');
