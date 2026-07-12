// ===== PERSONAL INFO PAGE SCRIPT =====

const SHEET_DATA = {
  genderBtn: {
    title: 'Select Gender',
    targetId: 'genderVal',
    options: ['Male', 'Female', 'Prefer not to say'],
  },
  maritalBtn: {
    title: 'Select Marital Status',
    targetId: 'maritalVal',
    options: ['Single', 'Married', 'Divorced', 'Widowed'],
  }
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

// Form submit validation & persistence
const form = document.getElementById('personalForm');
if (form) {
  form.addEventListener('submit', e => {
    e.preventDefault();

    const name = document.getElementById('fullname').value.trim();
    const idnumber = document.getElementById('idnumber').value.trim();
    const dob = document.getElementById('dob').value;
    const gender = document.getElementById('genderVal').textContent;
    const marital = document.getElementById('maritalVal').textContent;
    const phone = document.getElementById('phone').value.trim();

    if (!name) { alert('Please enter your full name as per National ID.'); return; }
    if (!idnumber) { alert('Please enter your National ID number.'); return; }
    if (!dob) { alert('Please enter your Date of Birth.'); return; }
    if (gender === 'Gender') { alert('Please select your gender.'); return; }
    if (marital === 'Marital Status') { alert('Please select your marital status.'); return; }
    if (!phone || phone.length < 9) { alert('Please enter a valid phone number.'); return; }

    // Save to local storage to personalize later pages
    localStorage.setItem('pesain_name', name);
    localStorage.setItem('pesain_phone', phone);
    
    // Reset previous loan simulation cache to force new generation
    localStorage.removeItem('pesain_loan_amount');
    localStorage.removeItem('pesain_loan_period');
    localStorage.removeItem('pesain_loan_fee');

    // Redirect to step 2
    window.location.href = 'work-income.html';
  });
}
