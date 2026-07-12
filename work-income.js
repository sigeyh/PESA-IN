// ===== WORK & INCOME PAGE SCRIPT =====

const SHEET_DATA = {
  occupationBtn: {
    title: 'Select Occupation',
    targetId: 'occupationVal',
    options: ['Employed (Salaried)', 'Self-Employed / Business', 'Freelancer / Gig Worker', 'Farmer', 'Civil Servant / Government', 'Student', 'Other'],
  },
  incomeBtn: {
    title: 'Monthly Income Range',
    targetId: 'incomeVal',
    options: ['Below KSH 10,000', 'KSH 10,000 – 30,000', 'KSH 30,000 – 60,000', 'KSH 60,000 – 100,000', 'Above KSH 100,000'],
  },
  residentialBtn: {
    title: 'Residential Status',
    targetId: 'residentialVal',
    options: ['Renting', 'Own House', 'Living with Family', 'Company Housing', 'Other'],
  },
  loansBtn: {
    title: 'Outstanding Loans',
    targetId: 'loansVal',
    options: ['No', 'Yes – Below KSH 10,000', 'Yes – KSH 10,000 – 50,000', 'Yes – Above KSH 50,000'],
  },
};

let activeTarget = null;

function openSheet(btnId) {
  const cfg = SHEET_DATA[btnId];
  if (!cfg) return;
  document.getElementById('sheetTitle').textContent = cfg.title;
  const list = document.getElementById('sheetOptions');
  list.innerHTML = '';
  cfg.options.forEach(opt => {
    const li = document.createElement('li');
    li.textContent = opt;
    li.onclick = () => selectOption(cfg.targetId, opt);
    list.appendChild(li);
  });
  activeTarget = cfg.targetId;
  document.getElementById('sheetOverlay').classList.remove('hidden');
}

function selectOption(targetId, value) {
  const el = document.getElementById(targetId);
  if (el) {
    el.textContent = value;
    el.classList.add('selected');
  }
  closeSheet();
}

function closeSheet() {
  document.getElementById('sheetOverlay').classList.add('hidden');
}

// Attach listeners
Object.keys(SHEET_DATA).forEach(id => {
  const btn = document.getElementById(id);
  if (btn) btn.addEventListener('click', () => openSheet(id));
});

// Form submit
const form = document.getElementById('workForm');
if (form) {
  form.addEventListener('submit', e => {
    e.preventDefault();

    const occupation = document.getElementById('occupationVal').textContent;
    const income = document.getElementById('incomeVal').textContent;
    const residential = document.getElementById('residentialVal').textContent;
    const loans = document.getElementById('loansVal').textContent;

    if (occupation === 'Occupation') { alert('Please select your occupation.'); return; }
    if (income === 'Monthly Income Range') { alert('Please select your monthly income range.'); return; }
    if (residential === 'Residential Status') { alert('Please select your residential status.'); return; }
    if (loans === 'Do you have any outstanding loans') { alert('Please specify if you have outstanding loans.'); return; }

    // Redirect to step 3
    window.location.href = 'disbursement.html';
  });
}
