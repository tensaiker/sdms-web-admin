const API_BASE = 'https://railway-hurray-uncurled.ngrok-free.dev/api';

const fetchOptions = {
    method: 'GET',
    headers: {
        'ngrok-skip-browser-warning': 'true', 
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'Cache-Control': 'no-cache' 
    }
};

let globalStudentsData = []; 
let globalViolationsData = [];
let currentStudentTab = 'Active';
let studentSearchQuery = '';
let studentCourseFilter = 'All Courses';
let currentViolationTab = 'All Students';
let violationSearchQuery = '';
let violationCourseFilter = 'All Courses';
let syncInterval;

document.addEventListener('DOMContentLoaded', () => {
    const loadingScreen = document.getElementById('loading-screen');
    if(loadingScreen) setTimeout(() => loadingScreen.style.display = 'none', 500);

    document.querySelectorAll('.sidebar-nav .nav-link').forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            const targetId = link.getAttribute('id').replace('nav-', '') + '-view';
            const finalId = targetId === 'incidents-view' ? 'incident-reports-view' : 
                          targetId === 'handbook-view' ? 'handbook-cms-view' : targetId;

            document.querySelectorAll('.nav-link').forEach(l => l.classList.remove('active'));
            document.querySelectorAll('.view-section').forEach(s => s.style.display = 'none');

            link.classList.add('active');
            const targetView = document.getElementById(finalId);
            if (targetView) {
                targetView.style.display = 'block';
                refreshActiveView(finalId);
            }
        });
    });

    document.querySelectorAll('.table-tabs').forEach(tabGroup => {
        tabGroup.addEventListener('click', (e) => {
            const btn = e.target.closest('.tab-btn');
            if (!btn) return;
            
            tabGroup.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            
            const filterText = btn.textContent.replace(/[0-9]/g, '').trim();

            if (tabGroup.id === 'student-tabs' || tabGroup.classList.contains('student-tabs')) {
                currentStudentTab = filterText;
                renderStudentsTable();
            } else if (tabGroup.id === 'violation-tabs') {
                currentViolationTab = filterText;
                renderViolationsTable();
            } else if (tabGroup.id === 'incident-tabs' || tabGroup.classList.contains('incident-tabs')) {
                fetchIncidents(filterText);
            }
        });
    });

    const studentsView = document.getElementById('students-view');
    if (studentsView) {
        const sSearch = studentsView.querySelector('input[type="text"]');
        const sCourse = studentsView.querySelector('select');
        if (sSearch) sSearch.addEventListener('input', (e) => { studentSearchQuery = e.target.value; renderStudentsTable(); });
        if (sCourse) sCourse.addEventListener('change', (e) => { studentCourseFilter = e.target.value; renderStudentsTable(); });
    }

    const violationsView = document.getElementById('violations-view');
    if (violationsView) {
        const vSearch = violationsView.querySelector('input[type="text"]');
        const vCourse = violationsView.querySelector('select');
        if (vSearch) vSearch.addEventListener('input', (e) => { violationSearchQuery = e.target.value; renderViolationsTable(); });
        if (vCourse) vCourse.addEventListener('change', (e) => { violationCourseFilter = e.target.value; renderViolationsTable(); });
    }

    const inputStudentId = document.getElementById('input_student_id');
    const displayNameField = document.getElementById('display_name');
    const displayCourseField = document.getElementById('display_course');

    if (inputStudentId) {
        inputStudentId.addEventListener('input', (e) => {
            const typedId = e.target.value.trim().toUpperCase();
            const student = globalStudentsData.find(s => 
                (s.student_id && s.student_id.toUpperCase() === typedId) || 
                (s.school_id && s.school_id.toUpperCase() === typedId)
            );

            if (student) {
                displayNameField.value = `${student.first_name} ${student.last_name}`;
                displayCourseField.value = student.department_name || student.course || "N/A";
            } else {
                displayNameField.value = "";
                displayCourseField.value = "";
            }
        });
    }

    const violationModal = document.getElementById('add-violation-modal');
    document.getElementById('open-add-violation')?.addEventListener('click', () => { if (violationModal) violationModal.style.display = 'flex'; });
    document.getElementById('close-violation-modal')?.addEventListener('click', () => { if (violationModal) violationModal.style.display = 'none'; });
    document.getElementById('cancel-violation-btn')?.addEventListener('click', () => { if (violationModal) violationModal.style.display = 'none'; });

    document.getElementById('btn_save_violation')?.addEventListener('click', async () => {
        const typedId = document.getElementById('input_student_id').value.trim();
        const vType = document.getElementById('select_violation_type').value;
        const vDesc = document.getElementById('input_description').value;

        if(!typedId || !vType || !vDesc) {
            alert("Please fill out all fields.");
            return;
        }

        const studentExists = globalStudentsData.find(s => 
            (s.student_id && s.student_id.toUpperCase() === typedId.toUpperCase()) || 
            (s.school_id && s.school_id.toUpperCase() === typedId.toUpperCase())
        );

        if(!studentExists) {
            alert("Student not found! Please check the ID for typos.");
            return;
        }

        const payload = {
            student_id: typedId,
            violation_type: vType,
            description: vDesc
        };

        try {
            const res = await fetch(`${API_BASE}/violations`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'ngrok-skip-browser-warning': 'true' },
                body: JSON.stringify(payload)
            });
            const result = await res.json();
            if(result.success) {
                alert("Violation Added!");
                if (violationModal) violationModal.style.display = 'none';
                
                document.getElementById('input_student_id').value = '';
                document.getElementById('input_description').value = '';
                displayNameField.value = '';
                displayCourseField.value = '';

                fetchViolations();
                loadDashboard();
            }
        } catch (err) { console.error(err); }
    });

    startGlobalSync();
    loadDashboard();
    setupCsvImport();
});

function startGlobalSync() {
    if (syncInterval) clearInterval(syncInterval);
    syncInterval = setInterval(() => {
        const activeView = document.querySelector('.view-section[style*="display: block"]');
        if (activeView) refreshActiveView(activeView.id);
        loadDashboard(); 
    }, 5000); 
}

function refreshActiveView(viewId) {
    if (viewId.includes('dashboard')) loadDashboard();
    if (viewId.includes('students')) fetchStudents(); 
    if (viewId.includes('violations')) fetchViolations();
    if (viewId.includes('incident')) fetchIncidents(document.querySelector('.incident-tabs .active, #incident-tabs .active')?.textContent.trim() || 'Pending');
    if (viewId.includes('handbook')) fetchHandbook();
}

async function loadDashboard() {
    try {
        const res = await fetch(`${API_BASE}/dashboard-stats?v=${Date.now()}`, fetchOptions);
        const data = await res.json();
        if (data.success) {
            const el1 = document.getElementById('stat-master-list');
            const el2 = document.getElementById('stat-pending-accounts');
            const el3 = document.getElementById('stat-account-violations');
            const el4 = document.getElementById('stat-new-reports');
            if (el1) el1.textContent = data.totalStudents || 0;
            if (el2) el2.textContent = data.pendingApprovals || 0;
            if (el3) el3.textContent = data.activeViolations || 0;
            if (el4) el4.textContent = data.newReports || 0;
        }
    } catch (err) { console.error(err); }
}

async function fetchStudents() {
    try {
        const res = await fetch(`${API_BASE}/students?v=${Date.now()}`, fetchOptions);
        const data = await res.json();
        if (data.success) {
            globalStudentsData = data.students; 
            renderStudentsTable();
        }
    } catch (err) { console.error(err); }
}

function renderStudentsTable() {
    const tbody = document.getElementById('student-table-body');
    if (!tbody) return;

    const safeData = globalStudentsData.map(s => {
        let rawStatus = (s.account_status || '').trim();
        
        // ✅ THE FIX: If MySQL errors out and saves a blank status, force it to Inactive!
        // This ensures they NEVER become 'Unregistered' and vanish.
        if (rawStatus === '' || rawStatus === 'null') {
            rawStatus = 'Inactive'; 
        }

        return { ...s, clean_status: rawStatus.toLowerCase(), display_status: rawStatus };
    });

    const activeCount = safeData.filter(s => ['approved', 'active'].includes(s.clean_status)).length;
    const pendingCount = safeData.filter(s => s.clean_status === 'pending').length;
    const inactiveCount = safeData.filter(s => !['approved', 'active', 'pending', 'unregistered'].includes(s.clean_status)).length; 

    const tabBtns = document.querySelectorAll('#student-tabs .tab-btn');
    if(tabBtns.length >= 3) {
        tabBtns[0].innerHTML = `Active <span class="badge">${activeCount}</span>`;
        tabBtns[1].innerHTML = `Pending <span class="badge">${pendingCount}</span>`;
        tabBtns[2].innerHTML = `Inactive <span class="badge">${inactiveCount}</span>`;
    }

    let filteredList = [];
    const f = currentStudentTab.toLowerCase();
    
    if (f === 'active') {
        filteredList = safeData.filter(s => ['approved', 'active'].includes(s.clean_status));
    } else if (f === 'pending') {
        filteredList = safeData.filter(s => s.clean_status === 'pending');
    } else if (f === 'inactive') {
        filteredList = safeData.filter(s => !['approved', 'active', 'pending', 'unregistered'].includes(s.clean_status));
    }

    if (studentCourseFilter && studentCourseFilter !== 'All Courses' && studentCourseFilter !== 'All') {
        filteredList = filteredList.filter(s => (s.department_name || s.course) === studentCourseFilter);
    }

    if (studentSearchQuery.trim() !== '') {
        const lowerQuery = studentSearchQuery.toLowerCase().trim();
        filteredList = filteredList.filter(s => 
            `${s.first_name} ${s.last_name}`.toLowerCase().includes(lowerQuery) ||
            (s.student_id || '').toLowerCase().includes(lowerQuery) ||
            (s.school_id || '').toLowerCase().includes(lowerQuery)
        );
    }

    if (filteredList.length === 0) {
        tbody.innerHTML = `<tr><td colspan="4" style="text-align:center; padding:20px; color:grey;">No records found.</td></tr>`;
        return;
    }

    tbody.innerHTML = filteredList.map(s => {
        const displayStatus = s.display_status; 
        let actionBtn = '';

        if (s.clean_status === 'pending') {
            actionBtn = `<button class="action-btn resolve" onclick="toggleStudentStatus('${s.student_id}', 'Pending')">Approve</button>`;
        } else if (['approved', 'active'].includes(s.clean_status)) {
            actionBtn = `<button class="action-btn decline" onclick="toggleStudentStatus('${s.student_id}', 'Approved')">Deactivate</button>`;
        } else {
            actionBtn = `<button class="action-btn resolve" onclick="toggleStudentStatus('${s.student_id}', 'Inactive')">Activate</button>`;
        }

        let pillClass = 'inactive'; 
        if (['approved', 'active'].includes(s.clean_status)) pillClass = 'active'; 
        else if (s.clean_status === 'pending') pillClass = 'pending'; 

        return `
        <tr>
            <td><strong>${s.first_name} ${s.last_name}</strong><br><small style="color:#6b7280;">${s.school_id || s.student_id}</small></td>
            <td>${s.department_name || s.course || 'N/A'}</td>
            <td><span class="status-pill ${pillClass}">${displayStatus}</span></td>
            <td>${actionBtn} <button class="action-btn">View</button></td>
        </tr>`;
    }).join('');
}

async function toggleStudentStatus(studentId, currentStatus) {
    const cleanStatus = currentStatus.toLowerCase().trim();
    
    let newStatus = '';
    if (['approved', 'active'].includes(cleanStatus)) {
        newStatus = 'Inactive'; 
    } else {
        newStatus = 'Approved'; 
    }
    
    if (!confirm(`Are you sure you want to update this student to ${newStatus}?`)) return;

    try {
        const response = await fetch(`${API_BASE}/activate-student`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'ngrok-skip-browser-warning': 'true' },
            body: JSON.stringify({ student_id: studentId, status: newStatus })
        });
        if ((await response.json()).success) fetchStudents();
    } catch (err) { console.error(err); }
}

async function fetchViolations() {
    try {
        const res = await fetch(`${API_BASE}/violations?v=${Date.now()}`, fetchOptions);
        const data = await res.json();
        if (data.success) {
            globalViolationsData = data.violations;
            renderViolationsTable();
        }
    } catch (err) { console.error(err); }
}

function renderViolationsTable() {
    const tbody = document.getElementById('violation-table-body');
    if (!tbody) return;

    let list = globalViolationsData || [];
    if (currentViolationTab === 'With Violations') list = list.filter(v => v.violation_type);
    else if (currentViolationTab === 'Clear Students') list = list.filter(v => !v.violation_type);

    if (violationCourseFilter && violationCourseFilter !== 'All Courses' && violationCourseFilter !== 'All') {
        list = list.filter(v => (v.department || v.course) === violationCourseFilter);
    }
    if (violationSearchQuery.trim() !== '') {
        const lowerQuery = violationSearchQuery.toLowerCase().trim();
        list = list.filter(v => `${v.first_name} ${v.last_name}`.toLowerCase().includes(lowerQuery) || (v.school_id || '').toLowerCase().includes(lowerQuery));
    }
    if (list.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding:20px; color:gray;">No students found.</td></tr>`;
        return;
    }
    tbody.innerHTML = list.map(v => {
        const isCleared = !v.violation_type; 
        return `<tr><td>${isCleared ? '---' : (v.date_recorded || v.timestamp ? new Date(v.date_recorded || v.timestamp).toLocaleDateString() : 'Recent')}</td><td><strong>${v.first_name} ${v.last_name}</strong><br><small>${v.school_id || v.student_id}</small></td><td>${isCleared ? '<span style="color:gray; font-style:italic;">No Record</span>' : v.violation_type}</td><td><span class="status-pill ${isCleared ? 'active' : 'inactive'}">${isCleared ? 'Cleared' : 'With Violation'}</span></td><td>${isCleared ? '' : `<button class="action-btn decline" onclick="clearViolation('${v.student_id}')">Clear</button>`}</td></tr>`;
    }).join('');
}

async function fetchIncidents(filter = 'Pending') {
    try {
        const res = await fetch(`${API_BASE}/incidents?v=${Date.now()}`, fetchOptions);
        const data = await res.json();
        const tbody = document.getElementById('incident-table-body');
        if (!tbody || !data.success) return;
        const list = (data.incidents || []).filter(i => (i.status || 'Pending').toLowerCase() === filter.toLowerCase());
        if (list.length === 0) { tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding:20px; color:gray;">No ${filter} incidents found.</td></tr>`; return; }
        
        tbody.innerHTML = list.map(i => {
            const statusLower = (i.status || 'pending').toLowerCase();
            const safeDesc = (i.violation_details || i.description || '').replace(/'/g, "\\'"); 
            let buttons = statusLower === 'pending' ? `<button class="action-btn resolve" onclick="updateIncidentStatus('${i.user_id}', '${safeDesc}', 'Approved')">Approve</button><button class="action-btn decline" onclick="updateIncidentStatus('${i.user_id}', '${safeDesc}', 'Declined')">Decline</button>` : (statusLower === 'approved' ? `<button class="action-btn resolve" onclick="updateIncidentStatus('${i.user_id}', '${safeDesc}', 'Resolved')">Resolve</button>` : `<span style="color:green; font-weight:bold;">Completed</span>`);
            return `<tr><td>${new Date(i.timestamp || i.date_reported).toLocaleDateString()}</td><td><strong>${i.reporter_name || 'Unknown'}</strong><br><small>${i.user_id || 'N/A'}</small></td><td>${i.violation_details || i.description || 'No Details'}</td><td><span class="status-pill ${statusLower}">${i.status || 'Pending'}</span></td><td>${buttons}</td></tr>`;
        }).join('');
    } catch (err) { console.error(err); }
}

async function clearViolation(studentId) {
    if (!confirm("Are you sure you want to clear this student's violation?")) return;
    try {
        const res = await fetch(`${API_BASE}/clear-violation`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'ngrok-skip-browser-warning': 'true' }, body: JSON.stringify({ student_id: studentId }) });
        if ((await res.json()).success) { fetchViolations(); loadDashboard(); }
    } catch (err) { console.error(err); }
}

async function updateIncidentStatus(user_id, violation_details, newStatus) {
    if (!confirm(`Mark this incident as ${newStatus}?`)) return;
    try {
        const res = await fetch(`${API_BASE}/update-incident`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'ngrok-skip-browser-warning': 'true' }, body: JSON.stringify({ user_id: user_id, violation_details: violation_details, status: newStatus }) });
        if ((await res.json()).success) { fetchIncidents(document.querySelector('.incident-tabs .active, #incident-tabs .active')?.textContent.trim() || 'Pending'); loadDashboard(); }
    } catch (err) { console.error(err); }
}

async function fetchHandbook() {
    try {
        const res = await fetch(`${API_BASE}/handbook?v=${Date.now()}`, fetchOptions);
        const data = await res.json();
        const container = document.getElementById('handbook-container');
        if (!container || !data.success) return;
        container.innerHTML = data.policies.map(p => `<div class="stat-card" style="margin-bottom:1rem; display:flex; justify-content:space-between; align-items:center;"><div><h4 style="margin:0; color:var(--primary);">${p.title}</h4><p style="margin:5px 0 0; color:gray; font-size:0.9rem;">${p.subtitle}</p></div><button class="action-btn decline" onclick="deletePolicy(${p.id})">Delete</button></div>`).join('');
    } catch (err) { console.error(err); }
}

async function deletePolicy(id) {
    if (!confirm("Delete this policy?")) return;
    try {
        const res = await fetch(`${API_BASE}/handbook/${id}`, { method: 'DELETE', headers: { 'ngrok-skip-browser-warning': 'true' } });
        if ((await res.json()).success) fetchHandbook();
    } catch (err) { console.error(err); }
}

function setupCsvImport() {
    const btn = document.getElementById('btn-import-csv');
    const input = document.getElementById('csv-import-input');
    if (!btn || !input) return;
    btn.onclick = () => input.click();
    input.onchange = async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = async (evt) => {
            try {
                const workbook = XLSX.read(evt.target.result, { type: 'binary' });
                const json = XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]]);
                if (confirm(`Detected ${json.length} students. Proceed with bulk import?`)) {
                    btn.innerText = 'Importing...';
                    const response = await fetch(`${API_BASE}/students/bulk-register`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'ngrok-skip-browser-warning': 'true' }, body: JSON.stringify({ students: json }) });
                    if ((await response.json()).success) { alert(`Import successful!`); fetchStudents(); loadDashboard(); }
                    btn.innerText = 'Import CSV Masterlist'; input.value = ""; 
                }
            } catch (err) { alert("Import failed."); btn.innerText = 'Import CSV Masterlist'; }
        };
        reader.readAsBinaryString(file);
    };
}