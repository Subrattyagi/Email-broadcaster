const fs = require('fs');
const path = require('path');
const PDFDocument = require('pdfkit');

const outPath = path.join(__dirname, '..', 'docs', 'MailBatch-Working-Guide.pdf');

const doc = new PDFDocument({
  margin: 50,
  size: 'A4',
  info: {
    Title: 'MailBatch Working Guide (Hinglish)',
    Author: 'MailBatch Notes',
  },
});

const stream = fs.createWriteStream(outPath);
doc.pipe(stream);

function h1(text) {
  doc.moveDown(0.4);
  doc.font('Helvetica-Bold').fontSize(18).fillColor('#111').text(text);
  doc.moveDown(0.25);
  doc.moveTo(50, doc.y).lineTo(545, doc.y).strokeColor('#333').stroke();
  doc.moveDown(0.6);
}

function h2(text) {
  doc.moveDown(0.7);
  if (doc.y > 720) doc.addPage();
  doc.font('Helvetica-Bold').fontSize(13).fillColor('#111').text(text);
  doc.moveDown(0.35);
}

function h3(text) {
  doc.moveDown(0.45);
  if (doc.y > 730) doc.addPage();
  doc.font('Helvetica-Bold').fontSize(11).fillColor('#222').text(text);
  doc.moveDown(0.2);
}

function p(text) {
  if (doc.y > 750) doc.addPage();
  doc.font('Helvetica').fontSize(10.5).fillColor('#222').text(text, {
    align: 'left',
    lineGap: 2,
  });
  doc.moveDown(0.35);
}

function bullet(items) {
  items.forEach((item) => {
    if (doc.y > 750) doc.addPage();
    doc.font('Helvetica').fontSize(10.5).fillColor('#222').text('•  ' + item, {
      indent: 10,
      lineGap: 1.5,
    });
  });
  doc.moveDown(0.3);
}

function mono(text) {
  if (doc.y > 740) doc.addPage();
  doc.font('Courier').fontSize(9).fillColor('#111').text(text, {
    lineGap: 1,
  });
  doc.moveDown(0.4);
}

function box(title, text) {
  if (doc.y > 700) doc.addPage();
  doc.font('Helvetica-Bold').fontSize(10.5).fillColor('#111').text(title);
  doc.font('Helvetica').fontSize(10.5).fillColor('#222').text(text, { lineGap: 2 });
  doc.moveDown(0.5);
}

function ensureSpace(minY) {
  if (doc.y > minY) doc.addPage();
}

// COVER
doc.font('Helvetica-Bold').fontSize(22).fillColor('#111').text('MailBatch');
doc.moveDown(0.2);
doc.font('Helvetica-Bold').fontSize(16).text('Poori Project Working Guide');
doc.moveDown(0.4);
doc.font('Helvetica').fontSize(11).fillColor('#444')
  .text('Language: Hinglish (easy understanding)');
doc.text('Major + minor details covered for interview / personal revision');
doc.moveDown(0.8);

box(
  'One line mein project kya hai?',
  'MailBatch ek chhota full-stack app hai jahan logged-in user ek saath kai emails ka batch submit karta hai. Background mein worker un emails ko bhejta hai (fake mailer ya real Gmail SMTP), MySQL mein har recipient ka status save hota hai, aur React UI pe progress dikhti hai.'
);

h1('1) Assignment ka asli matlab (Major)');
p('Yeh SUH Tech ka machine-round task hai. Focus UI polish pe nahi, backend correctness pe hai:');
bullet([
  'Auth: register/login + JWT',
  'Batch create with validation, duplicate remove, max 1000 recipients',
  'Redis + BullMQ queue + alag worker process',
  'Temporary fail pe retry (max 3, exponential backoff)',
  'Permanent fail (@bounce.test) pe retry mat karo',
  'Rate limit: max 5 emails per second',
  'Worker restart pe already sent mail dobara mat bhejo',
  'React: login, create batch, 3 sec polling, retry failed',
]);
box(
  'Important note',
  'Original brief mein simulated mailer maanga tha. Baad mein real SMTP (nodemailer + Gmail) optional add hua hai. Interview mein bolo: assignment mode fake mailer, SMTP env se real send.'
);

h1('2) High-level architecture (Major)');
mono(
  '[ React UI :8000 ]\n' +
    '        |  HTTP + JWT\n' +
    '        v\n' +
    '[ Express API :4000 ] --- Sequelize ---> [ MySQL ]\n' +
    '        |\n' +
    '        | add jobs\n' +
    '        v\n' +
    '[ Redis + BullMQ Queue ]\n' +
    '        |\n' +
    '        v\n' +
    '[ Worker process ] --- sendEmail() ---> Fake OR Gmail SMTP\n' +
    '        |\n' +
    '        +-- status update -----------> [ recipients table ]'
);
p('3 alag processes chahiye: API, Worker, React. Plus MySQL aur Redis running.');

h1('3) Folder structure (Minor)');
mono(
  'Email Broadcaster/\n' +
    '  .env                 secrets + DB/Redis/SMTP\n' +
    '  src/server.js        API start\n' +
    '  src/app.js           Express routes\n' +
    '  src/mailer.js        sendEmail fake/SMTP\n' +
    '  src/queue.js         BullMQ jobs\n' +
    '  src/worker.js        background sender\n' +
    '  src/utils.js         validate + dedupe\n' +
    '  src/routes/          auth + batches\n' +
    '  src/models/          User Batch Recipient\n' +
    '  src/migrations/      DB tables\n' +
    '  client/              React UI'
);

h1('4) Database design (Major)');
h3('users');
bullet([
  'id - primary key',
  'email - unique login',
  'passwordHash - bcrypt hash (plain password save nahi hota)',
]);
h3('batches');
bullet([
  'id - batchId API response mein',
  'userId - kis user ne banaya (ownership)',
  'subject - email subject',
]);
h3('recipients');
bullet([
  'batchId, name, email',
  'status = pending / sent / failed',
  'attempts - kitni baar try hua',
  'lastError - failure reason (UI pe dikhta hai)',
  'errorType = temporary / permanent (retry ke liye zaroori)',
  'messageId, sentAt',
]);
p('Indexes: batches.userId, recipients.batchId, (batchId, status) - counts fast ke liye.');

ensureSpace(650);
h1('5) Auth flow (Major)');
h3('Register - POST /auth/register');
bullet([
  'Email + password aata hai',
  'Format check, password min 6',
  'bcrypt.hash se passwordHash',
  'UI mein register page nahi - curl/API se karna hai',
]);
h3('Login - POST /auth/login');
bullet([
  'User dhundo + bcrypt.compare',
  'JWT sign with { id, email }',
  'Frontend token localStorage mein rakhta hai',
]);
h3('Auth middleware');
p('Har /batches* pe header: Authorization: Bearer <token>');
bullet([
  'Missing/invalid token -> 401',
  'Valid -> req.user set',
  'Ownership: batch hamesha userId se filter. Dusre ka batch -> 404',
]);

h1('6) Create batch flow (Major)');
p('Textarea format har line pe: Name,email@domain.com');
mono(
  'Aarav Sharma,aarav@example.com\n' +
    'Neha Singh,neha@example'
);
h3('Steps');
bullet([
  'Frontend parse -> [{name,email}]',
  'POST /batches with JWT',
  'cleanRecipients(): invalid format reject, duplicate reject, valid accept',
  'accepted > 1000 -> 400',
  'Transaction: Batch create + recipients pending',
  'Har accepted recipient ke liye queue job',
  'Turant response: { batchId, accepted, rejected, rejectedList }',
]);

ensureSpace(680);
box(
  'Rejected vs Failed (bahut important)',
  'Rejected = create time pe kaat diya (invalid/duplicate). DB row nahi bani. Failures list mein nahi dikhega.\n' +
    'Failed = accept hua, worker ne try kiya, send fail. Failures list mein reason dikhega.'
);

p('Assignment sample expected: accepted 4, rejected 2 (duplicate Priya + invalid neha@example). Kabir @bounce.test baad mein permanent fail.');

h1('7) Queue + Worker (Major - 25% marks)');
h3('Queue (src/queue.js)');
bullet([
  'Redis connection',
  'Queue name email-send',
  'attempts 3, exponential backoff delay 1000ms',
  'addEmailJob(recipientId) - ek job per recipient',
]);
h3('Worker algorithm');
bullet([
  'Job aayi -> recipient load',
  'Already sent -> skip (restart safety)',
  'Permanent failed -> skip',
  'sendEmail call',
  'Success -> status sent + messageId + sentAt',
  'Permanent error -> failed + errorType permanent + throw MAT karo',
  'Temporary -> attempts++; if >=3 failed else throw for BullMQ retry',
  'Rate limit max 5 emails / second',
]);
box(
  'Discussion point',
  'Worker mid-batch band karke restart karo. Already sent recipients dobara nahi jaate kyunki pehle status check hota hai.'
);

h1('8) Mailer - Fake vs Real SMTP');
h3('Fake (assignment default)');
bullet([
  '100-400ms wait',
  '@bounce.test -> PERMANENT',
  '~20% random TEMPORARY',
  'warna fake messageId',
  'Real inbox mein kuch nahi jaata',
]);
h3('Real SMTP (jab env set ho)');
mono(
  'SMTP_HOST=smtp.gmail.com\n' +
    'SMTP_PORT=587\n' +
    'SMTP_USER=your@gmail.com\n' +
    'SMTP_PASS=gmail_app_password\n' +
    'SMTP_FROM=MailBatch <your@gmail.com>'
);
p('Worker log: Mail mode: SMTP (real email) ya FAKE.');
h3('Domain check (Gmail bounce wala issue)');
p(
  'Problem: Gmail SMTP pehle accept karta hai -> app sent mark karti thi. Baad mein bounce aata tha (domain not found) jo UI pe nahi dikhta tha. Fix: send se pehle DNS MX/A check. Invalid domain -> turant PERMANENT fail + reason UI pe.'
);

h1('9) Baaki APIs');
bullet([
  'GET /batches - list + counts + pagination',
  'GET /batches/:id - counts + failures [{email, reason, attempts}]',
  'POST /batches/:id/retry-failed - sirf temporary failures requeue',
  'HTTP codes: 400 validation, 401 auth, 404 not found, 201 create',
]);

h1('10) Frontend');
bullet([
  'LoginPage - token save',
  'HomePage - create batch + accepted/rejected list',
  'BatchPage - har 3 sec poll, counts, failures, Retry failed',
  'PrivateRoute - no token to /login',
]);

h1('11) End-to-end story');
bullet([
  'Register + login -> JWT',
  'Create batch -> validate/dedupe -> pending + queue',
  'Worker send -> DB update',
  'UI 3s refresh -> progress',
  'Temp fail -> auto retry up to 3',
  'Permanent fail -> failures list, retry-failed se nahi uthenge',
  'Retry failed -> sirf temporary wapas queue',
]);

h1('12) Kaise chalaye');
mono(
  '1) MySQL + .env DB_PASSWORD\n' +
    '2) Redis: tools\\redis\\redis-server.exe --port 6379\n' +
    '3) npm install\n' +
    '4) node scripts/create-db.js\n' +
    '5) npm run migrate\n' +
    '6) node src/server.js\n' +
    '7) node src/worker.js\n' +
    '8) cd client && set PORT=8000 && npm start\n' +
    '9) http://localhost:8000'
);
p('Demo user (agar banaya): demo@example.com / secret123');

h1('13) Common confusion');
bullet([
  'Mail inbox nahi aayi -> fake mode / spam / invalid domain',
  'Gmail bounce aaya UI pe Failed nahi -> pehle SMTP accept=sent; ab domain check se pehle fail',
  'Invalid email Failures mein nahi -> woh rejected hota hai create pe',
  'Line skip -> format Name,email zaroori',
  'Worker silent -> Redis down / worker band',
  'CORS error -> CLIENT_ORIGIN frontend port se match kare',
]);

h1('14) Marks mindset');
bullet([
  '25% E2E: login create worker poll retry',
  '25% Queue: backoff, no permanent retry, 5/s, restart safety',
  '20% DB/API: migrations indexes counts REST',
  '10% Auth/validation',
  '10% Frontend',
  '10% Structure + explanation',
]);
p('Bonus unfinished: Jest tests, Docker, Socket.IO/SSE, scheduled jobs - README mein note hai.');

h1('15) 2-minute viva script');
box(
  'Bolne layak short answer',
  'Maine MailBatch banaya hai. User login karta hai JWT se. Batch create pe emails validate/dedupe hote hain, valid recipients MySQL mein pending save hote hain, aur Redis/BullMQ pe jobs jaati hain. Alag worker process jobs process karta hai - max 5/sec. Temporary fail pe 3 retries backoff ke sath, @bounce.test permanent hai isliye retry nahi. Restart pe agar status already sent hai to skip. React pe 3 second polling se counts aur failure reasons dikhte hain. Retry-failed sirf temporary failures ko dubara queue karta hai. Real Gmail SMTP optional hai env se; assignment ke hisaab se fake mailer bhi support hai.'
);

doc.moveDown(1);
doc.font('Helvetica-Oblique').fontSize(9).fillColor('#666')
  .text('Tip: Is PDF ko Chrome / Edge / Adobe Reader mein open karo. Cursor editor mein PDF binary jaisa dikh sakta hai.');
doc.text('Secrets (.env App Password / DB password) GitHub pe mat daalna.');

doc.end();

stream.on('finish', () => {
  console.log('PDF written:', outPath);
  console.log('Size bytes:', fs.statSync(outPath).size);
});
