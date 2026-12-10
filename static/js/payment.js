/* Cash payment form: loads admissions for the chosen patient and calculates change live */
(function () {
  'use strict';
  var form = document.getElementById('payment-form');
  if (!form) return;
  var cur = form.dataset.currency || '';
  var patient = document.getElementById('patient_id');
  var admission = document.getElementById('admission_id');
  var amount = document.getElementById('amount_due');
  var cash = document.getElementById('cash_received');
  var out = document.getElementById('change-output');
  var submit = document.getElementById('pay-submit');

  function cents(v) { var n = parseFloat(v); return isFinite(n) ? Math.round(n * 100) : NaN; }
  function fmt(c) {
    return cur + (c / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function update() {
    var due = cents(amount.value), got = cents(cash.value);
    out.className = 'change-box';
    submit.disabled = true;
    if (isNaN(due) || isNaN(got) || due <= 0) {
      out.textContent = 'Enter the treatment cost and cash received to see the change.';
    } else if (got < due) {
      out.textContent = 'Not enough cash. Short by ' + fmt(due - got) + '.';
      out.classList.add('bad');
    } else {
      out.textContent = 'Change to return: ' + fmt(got - due);
      out.classList.add('ok');
      submit.disabled = false;
    }
  }
  function loadAdmissions() {
    var chosen = admission.dataset.selected || '';
    admission.innerHTML = '';
    admission.add(new Option('No admission (outpatient / walk-in)', ''));
    if (!patient.value) return;
    var url = form.dataset.apiUrl.replace('/0/', '/' + encodeURIComponent(patient.value) + '/');
    fetch(url, { credentials: 'same-origin', headers: { Accept: 'application/json' } })
      .then(function (r) { return r.ok ? r.json() : []; })
      .then(function (rows) {
        rows.forEach(function (r) {
          var o = new Option(r.label, r.id);
          if (String(r.id) === chosen) o.selected = true;
          admission.add(o);
        });
        admission.dataset.selected = '';
      })
      .catch(function () {});
  }
  patient.addEventListener('change', loadAdmissions);
  amount.addEventListener('input', update);
  cash.addEventListener('input', update);
  loadAdmissions();
  update();
})();
