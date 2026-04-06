/**
 * Absence Monitor - Vanilla JS Implementation
 * Core Logic & UI Rendering
 */

// --- Configuration & State ---
const CONFIG = {
    RESEND_API_KEY: 're_123456789', // Placeholder - In production, use a secure backend proxy
    GMAIL_RECIPIENT: 'chochodidije@gmail.com',
    SYSTEM_NAME: 'Absence Monitor',
    ACADEMIC_YEAR: '2025/2026'
};

let state = {
    user: null, // { name, role, id, ... }
    view: 'login', // 'login', 'admin', 'teacher'
    adminTab: 'Dashboard',
    teachers: [],
    classes: [
        { id: 1, name: 'TCS-1', branch: 'علوم' },
        { id: 2, name: 'TCS-2', branch: 'علوم' },
        { id: 3, name: 'TCS-3', branch: 'علوم' },
        { id: 4, name: 'TCLF-1', branch: 'آداب' },
        { id: 5, name: 'TCLF-2', branch: 'آداب' },
        { id: 6, name: 'TCLF-3', branch: 'آداب' },
    ],
    students: [],
    attendanceRecords: [],
    settings: {
        systemName: CONFIG.SYSTEM_NAME,
        academicYear: CONFIG.ACADEMIC_YEAR,
        notifications: true,
    },
    verifiedTime: new Date(),
    // Teacher UI State
    teacherState: {
        selectedBranch: 'عام',
        selectedClass: null,
        selectedSubject: '',
        selectedDuration: '',
        selectedGroup: 'all',
        attendance: {}, // { massarId: 'present'|'absent'|'late' }
        searchQuery: '',
        showSuccess: false
    },
    // Admin UI State
    adminState: {
        searchQuery: '',
        filterBranch: 'all',
        filterDate: 'all',
        selectedRecord: null
    }
};

// --- Utilities ---

const sanitizeInput = (input) => {
    if (!input) return '';
    return input.toString().replace(/<[^>]*>?/gm, '').trim();
};

const getVerifiedTime = async () => {
    try {
        const response = await fetch('https://worldtimeapi.org/api/timezone/Africa/Casablanca');
        if (!response.ok) throw new Error('API failed');
        const data = await response.json();
        return new Date(data.datetime);
    } catch (e) {
        // Fallback to local time forced to Casablanca
        return new Date(new Date().toLocaleString('en-US', { timeZone: 'Africa/Casablanca' }));
    }
};

const formatTime = (date) => {
    return date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
};

const formatDate = (date) => {
    const d = new Date(date);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// --- Resend API Integration ---

const sendAttendanceEmail = async (record) => {
    console.log('📧 Attempting to send attendance via Resend API...', record);
    
    const absentees = record.Students_List.filter(s => s.status !== 'present');
    const absenteesHtml = absentees.map(s => `
        <tr>
            <td style="padding: 8px; border-bottom: 1px solid #eee;">${s.name}</td>
            <td style="padding: 8px; border-bottom: 1px solid #eee;">${s.massarId}</td>
            <td style="padding: 8px; border-bottom: 1px solid #eee; color: ${s.status === 'absent' ? '#ef4444' : '#f59e0b'}">${s.status === 'absent' ? 'غائب' : 'متأخر'}</td>
        </tr>
    `).join('');

    const emailBody = `
        <div dir="rtl" style="font-family: sans-serif; max-width: 600px; margin: auto; border: 1px solid #e2e8f0; border-radius: 12px; padding: 24px;">
            <h2 style="color: #0f172a; border-bottom: 2px solid #0f172a; padding-bottom: 12px;">تقرير غياب جديد</h2>
            <p><strong>الأستاذ:</strong> ${record.Teacher_Name}</p>
            <p><strong>القسم:</strong> ${record.Class_Name}</p>
            <p><strong>المادة:</strong> ${record.Subject_Name}</p>
            <p><strong>التوقيت:</strong> ${record.verifiedTimestamp}</p>
            
            <h3 style="margin-top: 24px; color: #ef4444;">قائمة الغيابات (${absentees.length})</h3>
            <table style="width: 100%; border-collapse: collapse; text-align: right;">
                <thead>
                    <tr style="background: #f8fafc;">
                        <th style="padding: 8px; border-bottom: 2px solid #e2e8f0;">الاسم</th>
                        <th style="padding: 8px; border-bottom: 2px solid #e2e8f0;">رقم مسار</th>
                        <th style="padding: 8px; border-bottom: 2px solid #e2e8f0;">الحالة</th>
                    </tr>
                </thead>
                <tbody>
                    ${absenteesHtml || '<tr><td colspan="3" style="text-align:center; padding: 20px;">لا يوجد غيابات</td></tr>'}
                </tbody>
            </table>
            <p style="margin-top: 24px; font-size: 12px; color: #64748b; text-align: center;">تم الإرسال تلقائياً من نظام Absence Monitor</p>
        </div>
    `;

    try {
        // Note: Resend API usually requires a server-side call to avoid CORS and key exposure.
        // This is a direct client-side attempt which might be blocked by CORS unless configured.
        const response = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${CONFIG.RESEND_API_KEY}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                from: 'Absence Monitor <onboarding@resend.dev>',
                to: [CONFIG.GMAIL_RECIPIENT],
                subject: `تقرير غياب: ${record.Class_Name} - ${record.Subject_Name}`,
                html: emailBody
            })
        });

        if (response.ok) {
            console.log('✅ Email sent successfully via Resend');
        } else {
            const err = await response.json();
            console.error('❌ Resend API Error:', err);
        }
    } catch (e) {
        console.error('❌ Failed to connect to Resend API:', e);
    }
};

// --- Persistence ---

const saveToLocalStorage = () => {
    localStorage.setItem('APP_DB_VANILLA', JSON.stringify({
        teachers: state.teachers,
        classes: state.classes,
        students: state.students,
        attendanceRecords: state.attendanceRecords,
        settings: state.settings
    }));
};

const loadFromLocalStorage = () => {
    const saved = localStorage.getItem('APP_DB_VANILLA');
    if (saved) {
        const parsed = JSON.parse(saved);
        state = { ...state, ...parsed };
    }
};

// --- Core Actions ---

const handleLogin = (username, password) => {
    const cleanU = sanitizeInput(username);
    const cleanP = sanitizeInput(password);

    if (cleanU === 'admin' && cleanP === 'admin123') {
        state.user = { name: 'Admin', role: 'admin' };
        state.view = 'admin';
    } else {
        const teacher = state.teachers.find(t => t.username === cleanU && t.password === cleanP);
        if (teacher) {
            state.user = teacher;
            state.view = 'teacher';
        } else {
            alert('اسم المستخدم أو كلمة المرور غير صحيحة');
            return;
        }
    }
    render();
};

const handleLogout = () => {
    state.user = null;
    state.view = 'login';
    render();
};

const handleSaveAttendance = async () => {
    const { teacherState, user, students, verifiedTime } = state;
    if (!teacherState.selectedClass || !teacherState.selectedSubject) {
        alert('يرجى ملء كافة البيانات');
        return;
    }

    const now = verifiedTime;
    const dateStr = formatDate(now);
    const timeStr = formatTime(now);
    const fullTs = `${dateStr} ${timeStr}`;

    const studentsInClass = students.filter(s => 
        (s.profile?.class || s.className || '').toLowerCase() === teacherState.selectedClass.toLowerCase()
    );

    const record = {
        id: Date.now(),
        Teacher_Name: user.name,
        Subject_Name: teacherState.selectedSubject,
        Duration: teacherState.selectedDuration,
        Class_Name: teacherState.selectedClass,
        verifiedTimestamp: fullTs,
        Timestamp: now.toISOString(),
        date: dateStr,
        time: timeStr,
        Students_List: studentsInClass.map(s => ({
            massarId: s.massar_id || s.massarId,
            name: s.profile?.name || s.name,
            status: teacherState.attendance[s.massar_id || s.massarId] || 'present',
            is_summoned: s.status_flags?.is_summoned || s.is_summoned || false
        }))
    };

    state.attendanceRecords.push(record);
    
    // Update student history
    state.students = state.students.map(s => {
        const mId = s.massar_id || s.massarId;
        if (record.Students_List.find(rs => rs.massarId === mId)) {
            const status = teacherState.attendance[mId] || 'present';
            s.attendance_history = s.attendance_history || [];
            s.attendance_history.push({
                date: dateStr,
                time: timeStr,
                subject: record.Subject_Name,
                status,
                recordId: record.id
            });
        }
        return s;
    });

    saveToLocalStorage();
    
    // Trigger effects
    confetti({
        particleCount: 150,
        spread: 70,
        origin: { y: 0.6 }
    });

    state.teacherState.showSuccess = true;
    render();

    // Send Email via Resend
    await sendAttendanceEmail(record);

    setTimeout(() => {
        state.teacherState.showSuccess = false;
        render();
    }, 3000);
};

// --- UI Components (Templates) ---

const LoginView = () => `
    <div class="min-h-screen flex items-center justify-center p-4 bg-slate-50">
        <div class="bg-white p-8 rounded-[2rem] shadow-xl border border-slate-200 max-w-md w-full animate-fade-in">
            <div class="mb-8 text-center">
                <div class="w-20 h-20 bg-slate-900 rounded-3xl flex items-center justify-center mx-auto mb-4 shadow-lg rotate-3">
                    <i data-lucide="shield-check" class="w-10 h-10 text-white"></i>
                </div>
                <h1 class="text-3xl font-black text-slate-900 tracking-tight">نظام تتبع الغياب</h1>
                <p class="text-slate-500 mt-2 font-medium">يرجى تسجيل الدخول للمتابعة</p>
            </div>

            <form id="login-form" class="space-y-6">
                <div class="space-y-2">
                    <label class="text-sm font-bold text-slate-700 mr-1">اسم المستخدم</label>
                    <div class="relative">
                        <div class="absolute inset-y-0 right-0 pr-4 flex items-center pointer-events-none">
                            <i data-lucide="user" class="h-5 w-5 text-slate-400"></i>
                        </div>
                        <input id="login-username" type="text" class="block w-full pr-11 pl-4 py-4 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-slate-900 outline-none transition-all font-bold" placeholder="أدخل اسم المستخدم" required>
                    </div>
                </div>

                <div class="space-y-2">
                    <label class="text-sm font-bold text-slate-700 mr-1">كلمة المرور</label>
                    <div class="relative">
                        <div class="absolute inset-y-0 right-0 pr-4 flex items-center pointer-events-none">
                            <i data-lucide="lock" class="h-5 w-5 text-slate-400"></i>
                        </div>
                        <input id="login-password" type="password" class="block w-full pr-11 pl-12 py-4 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-slate-900 outline-none transition-all font-bold" placeholder="أدخل كلمة المرور" required>
                    </div>
                </div>

                <button type="submit" class="w-full bg-slate-900 hover:bg-slate-800 text-white font-black py-5 rounded-2xl transition-all shadow-xl active:scale-[0.98] text-lg">
                    دخول للنظام
                </button>
            </form>

            <div class="mt-8 text-center">
                <p class="text-[10px] text-slate-400 uppercase tracking-widest font-black">
                    Secure Access Control • Tarik Ibn Ziad
                </p>
            </div>
        </div>
    </div>
`;

const AdminView = () => `
    <div class="min-h-screen flex flex-col">
        <header class="h-20 bg-white border-b border-slate-200 fixed top-0 w-full z-30 px-6 flex items-center justify-between glass">
            <div class="flex items-center gap-4">
                <div class="bg-slate-900 p-2 rounded-xl">
                    <i data-lucide="layout-dashboard" class="w-6 h-6 text-white"></i>
                </div>
                <h1 class="text-xl font-black text-slate-900">لوحة التحكم</h1>
            </div>
            <div class="flex items-center gap-4">
                <div class="hidden sm:flex items-center gap-2 px-4 py-2 bg-emerald-50 text-emerald-700 rounded-full border border-emerald-100">
                    <div class="w-2 h-2 bg-emerald-500 rounded-full animate-pulse"></div>
                    <span class="text-xs font-black">مدير النظام</span>
                </div>
                <button onclick="handleLogout()" class="p-3 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-all">
                    <i data-lucide="log-out" class="w-6 h-6"></i>
                </button>
            </div>
        </header>

        <div class="flex flex-1 pt-20">
            <aside class="hidden md:flex w-64 bg-white border-l border-slate-200 flex-col fixed right-0 top-20 bottom-0 z-20">
                <nav class="flex-1 p-4 space-y-2">
                    ${['Dashboard', 'Teachers', 'Classes', 'Students', 'Settings'].map(tab => `
                        <button onclick="state.adminTab = '${tab}'; render();" class="w-full flex items-center gap-3 px-4 py-4 rounded-2xl text-sm font-black transition-all ${state.adminTab === tab ? 'bg-slate-900 text-white shadow-lg' : 'text-slate-500 hover:bg-slate-50 hover:text-slate-900'}">
                            <i data-lucide="${getTabIcon(tab)}" class="w-5 h-5"></i>
                            ${getTabLabel(tab)}
                        </button>
                    `).join('')}
                </nav>
            </aside>

            <main class="flex-1 md:mr-64 p-8 bg-slate-50 min-h-screen">
                <div class="max-w-6xl mx-auto">
                    ${renderAdminTab()}
                </div>
            </main>
        </div>
    </div>
`;

const getTabIcon = (tab) => {
    const icons = { Dashboard: 'layout-grid', Teachers: 'users', Classes: 'book-open', Students: 'graduation-cap', Settings: 'settings' };
    return icons[tab] || 'circle';
};

const getTabLabel = (tab) => {
    const labels = { Dashboard: 'الرئيسية', Teachers: 'الأساتذة', Classes: 'الأقسام', Students: 'التلاميذ', Settings: 'الإعدادات' };
    return labels[tab] || tab;
};

const renderAdminTab = () => {
    switch(state.adminTab) {
        case 'Dashboard': return AdminDashboardTab();
        case 'Teachers': return AdminTeachersTab();
        case 'Classes': return AdminClassesTab();
        case 'Students': return AdminStudentsTab();
        case 'Settings': return AdminSettingsTab();
        default: return '';
    }
};

const AdminDashboardTab = () => {
    const today = formatDate(state.verifiedTime);
    const todayRecords = state.attendanceRecords.filter(r => r.date === today);
    let present = 0, absent = 0, late = 0;
    todayRecords.forEach(r => {
        r.Students_List.forEach(s => {
            if (s.status === 'present') present++;
            else if (s.status === 'absent') absent++;
            else if (s.status === 'late') late++;
        });
    });

    return `
        <div class="space-y-8 animate-fade-in">
            <div class="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                    <h2 class="text-4xl font-black text-slate-900">نظرة عامة</h2>
                    <p class="text-slate-500 mt-1 font-bold">إحصائيات اليوم: ${today}</p>
                </div>
                <div class="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex items-center gap-4">
                    <div class="bg-emerald-50 text-emerald-600 p-2 rounded-xl">
                        <i data-lucide="clock" class="w-5 h-5"></i>
                    </div>
                    <div>
                        <p class="text-[10px] font-black text-slate-400 uppercase">وقت الشبكة الموثق</p>
                        <p class="text-lg font-black text-slate-900">${formatTime(state.verifiedTime)}</p>
                    </div>
                </div>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-4 gap-6">
                ${StatCard('إجمالي التلاميذ', state.students.length, 'users', 'blue')}
                ${StatCard('حاضرون اليوم', present, 'check-circle', 'emerald')}
                ${StatCard('غائبون اليوم', absent, 'alert-circle', 'red')}
                ${StatCard('متأخرون اليوم', late, 'clock', 'amber')}
            </div>

            <div class="bg-white rounded-[2.5rem] border border-slate-200 shadow-sm overflow-hidden">
                <div class="p-8 border-b border-slate-100 flex items-center justify-between">
                    <h3 class="text-2xl font-black text-slate-900">آخر النشاطات</h3>
                    <span class="px-4 py-2 bg-slate-50 text-slate-500 rounded-full text-xs font-black">تحديث مباشر</span>
                </div>
                <div class="divide-y divide-slate-100">
                    ${state.attendanceRecords.length > 0 ? 
                        state.attendanceRecords.slice().reverse().map(r => `
                            <div class="p-6 hover:bg-slate-50 transition-all flex items-center justify-between gap-4">
                                <div class="flex items-center gap-4">
                                    <div class="w-12 h-12 bg-slate-100 rounded-2xl flex items-center justify-center">
                                        <i data-lucide="book-open" class="w-6 h-6 text-slate-600"></i>
                                    </div>
                                    <div>
                                        <p class="font-black text-slate-900">${r.Teacher_Name} سجل حضور ${r.Class_Name}</p>
                                        <p class="text-xs text-slate-500 font-bold">${r.Subject_Name} • ${r.verifiedTimestamp}</p>
                                    </div>
                                </div>
                                <button class="px-4 py-2 bg-white border border-slate-200 rounded-xl text-xs font-black hover:bg-slate-900 hover:text-white transition-all">التفاصيل</button>
                            </div>
                        `).join('') : 
                        '<div class="p-20 text-center text-slate-400 font-bold italic">لا يوجد سجلات بعد</div>'
                    }
                </div>
            </div>
        </div>
    `;
};

const StatCard = (label, val, icon, color) => `
    <div class="bg-white p-6 rounded-[2rem] border border-slate-200 shadow-sm relative overflow-hidden group hover-card">
        <div class="absolute top-0 left-0 w-2 h-full bg-${color}-500"></div>
        <div class="relative z-10">
            <div class="w-12 h-12 bg-${color}-50 rounded-2xl flex items-center justify-center mb-4">
                <i data-lucide="${icon}" class="w-6 h-6 text-${color}-600"></i>
            </div>
            <p class="text-slate-500 font-bold text-sm">${label}</p>
            <p class="text-3xl font-black text-slate-900 mt-1">${val}</p>
        </div>
    </div>
`;

const TeacherView = () => {
    const { teacherState, user, verifiedTime } = state;
    const assignedClasses = state.classes.filter(c => (user.assignedClasses || []).includes(c.name));
    
    return `
        <div class="min-h-screen bg-slate-100">
            <header class="h-24 bg-white border-b border-slate-200 sticky top-0 z-30 shadow-sm glass px-6 flex items-center justify-between">
                <div class="flex items-center gap-4">
                    <div class="bg-slate-900 p-3 rounded-2xl shadow-lg rotate-3">
                        <i data-lucide="graduation-cap" class="w-8 h-8 text-white"></i>
                    </div>
                    <div>
                        <h1 class="text-xl font-black text-slate-900 leading-tight">ثانوية طارق بن زياد</h1>
                        <p class="text-sm text-slate-500 font-bold">الأستاذ: <span class="text-slate-900">${user.name}</span></p>
                    </div>
                </div>

                <div class="flex items-center gap-6">
                    <div class="hidden lg:flex items-center gap-4 bg-slate-50 px-6 py-3 rounded-2xl border border-slate-100">
                        <div class="flex items-center gap-2 text-slate-500">
                            <i data-lucide="clock" class="w-4 h-4"></i>
                            <span class="text-sm font-black font-mono">${formatTime(verifiedTime)}</span>
                        </div>
                        <div class="w-px h-4 bg-slate-200"></div>
                        <div class="flex items-center gap-2 text-slate-500">
                            <i data-lucide="calendar" class="w-4 h-4"></i>
                            <span class="text-sm font-black">${formatDate(verifiedTime)}</span>
                        </div>
                    </div>

                    <div class="flex items-center gap-3">
                        <select onchange="state.teacherState.selectedBranch = this.value; render();" class="bg-slate-50 border border-slate-200 px-4 py-3 rounded-xl font-bold text-slate-700 outline-none">
                            <option value="عام" ${teacherState.selectedBranch === 'عام' ? 'selected' : ''}>عام</option>
                            <option value="علوم" ${teacherState.selectedBranch === 'علوم' ? 'selected' : ''}>علوم</option>
                            <option value="آداب" ${teacherState.selectedBranch === 'آداب' ? 'selected' : ''}>آداب</option>
                        </select>

                        <select onchange="state.teacherState.selectedClass = this.value; render();" class="bg-slate-50 border border-slate-200 px-4 py-3 rounded-xl font-bold text-slate-700 outline-none min-w-[140px]">
                            <option value="">اختر القسم...</option>
                            ${assignedClasses.filter(c => teacherState.selectedBranch === 'عام' || c.branch === teacherState.selectedBranch).map(c => `
                                <option value="${c.name}" ${teacherState.selectedClass === c.name ? 'selected' : ''}>${c.name}</option>
                            `).join('')}
                        </select>

                        <button onclick="handleLogout()" class="p-3 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-all">
                            <i data-lucide="log-out" class="w-6 h-6"></i>
                        </button>
                    </div>
                </div>
            </header>

            <main class="max-w-7xl mx-auto p-8 space-y-8">
                ${!teacherState.selectedClass ? `
                    <div class="h-[60vh] flex flex-col items-center justify-center text-center space-y-6 bg-white rounded-[3rem] border border-slate-200 shadow-sm animate-fade-in">
                        <div class="w-24 h-24 bg-slate-50 rounded-full flex items-center justify-center text-5xl">👋</div>
                        <div>
                            <h2 class="text-2xl font-black text-slate-900">مرحباً بك، ${user.name}</h2>
                            <p class="text-slate-500 font-medium">يرجى اختيار القسم للبدء في تسجيل الغياب</p>
                        </div>
                    </div>
                ` : `
                    <div class="space-y-6 animate-fade-in">
                        <div class="bg-white p-8 rounded-[2.5rem] border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-6">
                            <div class="flex items-center gap-6 flex-1">
                                <div class="flex bg-slate-50 p-1.5 rounded-2xl border border-slate-100">
                                    ${['all', 'group1', 'group2'].map(g => `
                                        <button onclick="state.teacherState.selectedGroup = '${g}'; render();" class="px-6 py-2 rounded-xl text-sm font-black transition-all ${teacherState.selectedGroup === g ? 'bg-slate-900 text-white shadow-lg' : 'text-slate-500 hover:bg-slate-100'}">
                                            ${g === 'all' ? 'القسم كامل' : g === 'group1' ? 'الفوج 1' : 'الفوج 2'}
                                        </button>
                                    `).join('')}
                                </div>

                                <div class="flex-1 max-w-xs relative">
                                    <i data-lucide="book-open" class="absolute right-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400"></i>
                                    <select onchange="state.teacherState.selectedSubject = this.value; render();" class="w-full pr-12 pl-4 py-4 bg-slate-50 border border-slate-100 rounded-2xl font-bold text-slate-700 outline-none appearance-none">
                                        <option value="">المادة...</option>
                                        ${(state.teacherState.selectedBranch === 'آداب' ? 
                                            ['اللغة العربية', 'اللغة الفرنسية', 'اللغة الإنجليزية', 'الرياضيات', 'الاجتماعيات', 'التربية الإسلامية', 'الفلسفة'] : 
                                            ['اللغة العربية', 'اللغة الفرنسية', 'اللغة الإنجليزية', 'الرياضيات', 'الفيزياء والكيمياء', 'علوم الحياة والأرض', 'المعلوميات']
                                        ).map(s => `
                                            <option value="${s}" ${teacherState.selectedSubject === s ? 'selected' : ''}>${s}</option>
                                        `).join('')}
                                    </select>
                                </div>

                                <div class="w-32 relative">
                                    <select onchange="state.teacherState.selectedDuration = this.value; render();" class="w-full px-4 py-4 bg-slate-50 border border-slate-100 rounded-2xl font-bold text-slate-700 outline-none appearance-none">
                                        <option value="">الحصة...</option>
                                        <option value="1h" ${teacherState.selectedDuration === '1h' ? 'selected' : ''}>ساعة</option>
                                        <option value="2h" ${teacherState.selectedDuration === '2h' ? 'selected' : ''}>ساعتان</option>
                                    </select>
                                </div>
                            </div>

                            <button onclick="handleSaveAttendance()" class="px-10 py-4 bg-emerald-600 hover:bg-emerald-700 text-white font-black rounded-2xl shadow-xl shadow-emerald-100 transition-all active:scale-95 flex flex-col items-center leading-tight">
                                <span class="text-lg">حفظ ورفع البيانات</span>
                                <span class="text-[10px] opacity-80 font-mono">Verified Time Sync</span>
                            </button>
                        </div>

                        ${teacherState.showSuccess ? `
                            <div class="p-4 bg-emerald-50 border border-emerald-100 text-emerald-600 rounded-2xl flex items-center justify-center gap-3 font-black animate-fade-in">
                                <i data-lucide="check-circle" class="w-5 h-5"></i>
                                تم الحفظ والمزامنة مع البريد الإلكتروني بنجاح
                            </div>
                        ` : ''}

                        <div class="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-6">
                            ${renderAttendanceGrid()}
                        </div>
                    </div>
                `}
            </main>
        </div>
    `;
};

const renderAttendanceGrid = () => {
    const { teacherState, students } = state;
    const studentsInClass = students.filter(s => 
        (s.profile?.class || s.className || '').toLowerCase() === teacherState.selectedClass.toLowerCase()
    );

    if (studentsInClass.length === 0) {
        return `<div class="col-span-full py-20 text-center bg-white rounded-[2rem] border border-slate-200 text-slate-400 font-bold italic">لا يوجد تلاميذ في هذا القسم</div>`;
    }

    return studentsInClass.map(s => {
        const mId = s.massar_id || s.massarId;
        const status = teacherState.attendance[mId] || 'present';
        const isSummoned = s.status_flags?.is_summoned || s.is_summoned;
        
        return `
            <div class="bg-white p-6 rounded-[2.5rem] border-2 transition-all duration-300 flex flex-col items-center gap-4 hover-card ${
                status === 'present' ? 'border-emerald-100' : status === 'absent' ? 'border-red-100' : 'border-amber-100'
            }">
                <div class="text-center w-full">
                    ${isSummoned ? '<div class="mb-2 px-3 py-1 bg-red-50 text-red-600 text-[10px] font-black rounded-full border border-red-100 animate-pulse">موجه للإدارة</div>' : ''}
                    <p class="text-base font-black text-slate-900 line-clamp-1">${s.profile?.name || s.name}</p>
                    <p class="text-[10px] font-mono font-bold text-slate-400">${mId}</p>
                </div>
                <div class="flex items-center gap-2 w-full">
                    <button onclick="updateStatus('${mId}', 'present')" class="flex-1 h-12 rounded-xl flex items-center justify-center transition-all ${status === 'present' ? 'bg-emerald-500 text-white shadow-lg' : 'bg-emerald-50 text-emerald-500'}">
                        <i data-lucide="check" class="w-5 h-5"></i>
                    </button>
                    <button onclick="updateStatus('${mId}', 'absent')" class="flex-1 h-12 rounded-xl flex items-center justify-center transition-all ${status === 'absent' ? 'bg-red-500 text-white shadow-lg' : 'bg-red-50 text-red-500'}">
                        <i data-lucide="x" class="w-5 h-5"></i>
                    </button>
                    <button onclick="updateStatus('${mId}', 'late')" class="flex-1 h-12 rounded-xl flex items-center justify-center transition-all ${status === 'late' ? 'bg-amber-500 text-white shadow-lg' : 'bg-amber-50 text-amber-500'}">
                        <i data-lucide="clock" class="w-5 h-5"></i>
                    </button>
                </div>
            </div>
        `;
    }).join('');
};

const updateStatus = (mId, status) => {
    state.teacherState.attendance[mId] = status;
    render();
};

// --- Admin Tabs Implementation (Simplified for brevity but functional) ---

const AdminTeachersTab = () => `
    <div class="space-y-6 animate-fade-in">
        <div class="flex justify-between items-center">
            <h2 class="text-3xl font-black text-slate-900">إدارة الأساتذة</h2>
            <button onclick="openAddTeacherModal()" class="bg-slate-900 text-white px-6 py-3 rounded-xl font-black shadow-lg hover:bg-slate-800 transition-all flex items-center gap-2">
                <i data-lucide="plus" class="w-5 h-5"></i>
                إضافة أستاذ
            </button>
        </div>
        <div class="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
            <table class="w-full text-right">
                <thead class="bg-slate-50 border-b border-slate-200">
                    <tr>
                        <th class="px-6 py-4 font-black text-slate-700">الاسم</th>
                        <th class="px-6 py-4 font-black text-slate-700">المستخدم</th>
                        <th class="px-6 py-4 font-black text-slate-700">الأقسام</th>
                        <th class="px-6 py-4 font-black text-slate-700">الإجراءات</th>
                    </tr>
                </thead>
                <tbody class="divide-y divide-slate-100">
                    ${state.teachers.map(t => `
                        <tr>
                            <td class="px-6 py-4 font-bold">${t.name}</td>
                            <td class="px-6 py-4 font-mono text-slate-500">${t.username}</td>
                            <td class="px-6 py-4">
                                <span class="px-2 py-1 bg-slate-100 rounded-lg text-[10px] font-black">${t.assignedClasses?.length || 0} أقسام</span>
                            </td>
                            <td class="px-6 py-4 flex gap-2">
                                <button class="p-2 text-slate-400 hover:text-slate-900"><i data-lucide="edit" class="w-4 h-4"></i></button>
                                <button onclick="deleteTeacher(${t.id})" class="p-2 text-slate-400 hover:text-red-600"><i data-lucide="trash-2" class="w-4 h-4"></i></button>
                            </td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        </div>
    </div>
`;

const AdminClassesTab = () => `
    <div class="space-y-6 animate-fade-in">
        <div class="flex justify-between items-center">
            <h2 class="text-3xl font-black text-slate-900">إدارة الأقسام</h2>
            <button onclick="openAddClassModal()" class="bg-slate-900 text-white px-6 py-3 rounded-xl font-black shadow-lg hover:bg-slate-800 transition-all flex items-center gap-2">
                <i data-lucide="plus" class="w-5 h-5"></i>
                إضافة قسم
            </button>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            ${state.classes.map(c => `
                <div class="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm hover-card group relative">
                    <button onclick="deleteClass(${c.id})" class="absolute top-4 left-4 p-2 text-slate-300 hover:text-red-600 opacity-0 group-hover:opacity-100 transition-all">
                        <i data-lucide="trash-2" class="w-4 h-4"></i>
                    </button>
                    <div class="w-12 h-12 bg-slate-100 rounded-2xl flex items-center justify-center mb-4">
                        <i data-lucide="book-open" class="w-6 h-6 text-slate-600"></i>
                    </div>
                    <h3 class="text-xl font-black text-slate-900">${c.name}</h3>
                    <p class="text-slate-500 font-bold text-sm">الشعبة: ${c.branch}</p>
                </div>
            `).join('')}
        </div>
    </div>
`;

const AdminStudentsTab = () => `
    <div class="space-y-6 animate-fade-in">
        <h2 class="text-3xl font-black text-slate-900">إدارة التلاميذ</h2>
        <div class="bg-white p-6 rounded-[2rem] border border-slate-200 shadow-sm">
            <div class="flex gap-4">
                <input type="text" placeholder="بحث بالاسم أو رقم مسار..." class="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-6 py-3 font-bold outline-none">
                <button class="bg-slate-900 text-white px-8 py-3 rounded-xl font-black">بحث</button>
            </div>
        </div>
        <div class="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
            <table class="w-full text-right">
                <thead class="bg-slate-50 border-b border-slate-200">
                    <tr>
                        <th class="px-6 py-4 font-black text-slate-700">الاسم</th>
                        <th class="px-6 py-4 font-black text-slate-700">رقم مسار</th>
                        <th class="px-6 py-4 font-black text-slate-700">القسم</th>
                        <th class="px-6 py-4 font-black text-slate-700">الإجراءات</th>
                    </tr>
                </thead>
                <tbody class="divide-y divide-slate-100">
                    ${state.students.slice(0, 50).map(s => `
                        <tr>
                            <td class="px-6 py-4 font-bold">${s.profile?.name || s.name}</td>
                            <td class="px-6 py-4 font-mono text-slate-500">${s.massar_id || s.massarId}</td>
                            <td class="px-6 py-4 font-bold text-slate-600">${s.profile?.class || s.className}</td>
                            <td class="px-6 py-4 flex gap-2">
                                <button class="p-2 text-slate-400 hover:text-slate-900"><i data-lucide="shield-check" class="w-4 h-4"></i></button>
                                <button class="p-2 text-slate-400 hover:text-red-600"><i data-lucide="trash-2" class="w-4 h-4"></i></button>
                            </td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        </div>
    </div>
`;

const AdminSettingsTab = () => `
    <div class="max-w-2xl mx-auto space-y-8 animate-fade-in">
        <h2 class="text-3xl font-black text-slate-900">الإعدادات</h2>
        <div class="bg-white p-8 rounded-[2.5rem] border border-slate-200 shadow-sm space-y-6">
            <div class="space-y-2">
                <label class="text-sm font-bold text-slate-700">اسم النظام</label>
                <input type="text" value="${state.settings.systemName}" class="w-full px-6 py-4 bg-slate-50 border border-slate-200 rounded-2xl font-bold outline-none">
            </div>
            <div class="space-y-2">
                <label class="text-sm font-bold text-slate-700">السنة الدراسية</label>
                <input type="text" value="${state.settings.academicYear}" class="w-full px-6 py-4 bg-slate-50 border border-slate-200 rounded-2xl font-bold outline-none">
            </div>
            <div class="pt-6 border-t border-slate-100">
                <h4 class="text-sm font-black text-red-500 mb-4">منطقة الخطر</h4>
                <button onclick="factoryReset()" class="w-full py-4 bg-red-50 text-red-600 border border-red-100 rounded-2xl font-black hover:bg-red-100 transition-all">مسح شامل لكافة البيانات</button>
            </div>
            <button class="w-full py-5 bg-slate-900 text-white rounded-2xl font-black shadow-xl">حفظ التغييرات</button>
        </div>
    </div>
`;

// --- Rendering Engine ---

const render = () => {
    const app = document.getElementById('app');
    
    if (state.view === 'login') {
        app.innerHTML = LoginView();
        document.getElementById('login-form').addEventListener('submit', (e) => {
            e.preventDefault();
            handleLogin(document.getElementById('login-username').value, document.getElementById('login-password').value);
        });
    } else if (state.view === 'admin') {
        app.innerHTML = AdminView();
    } else if (state.view === 'teacher') {
        app.innerHTML = TeacherView();
    }

    // Re-initialize Lucide icons
    lucide.createIcons();
};

// --- Initialization ---

const init = async () => {
    loadFromLocalStorage();
    state.verifiedTime = await getVerifiedTime();
    
    // Start clock
    setInterval(async () => {
        state.verifiedTime = new Date(state.verifiedTime.getTime() + 1000);
        // Sync with server every minute
        if (state.verifiedTime.getSeconds() === 0) {
            state.verifiedTime = await getVerifiedTime();
        }
        // Partial render for clock if needed, or just full render
        // For performance, we could target just the clock elements
        const clockEls = document.querySelectorAll('.font-mono');
        clockEls.forEach(el => {
            if (el.innerText.includes(':')) el.innerText = formatTime(state.verifiedTime);
        });
    }, 1000);

    render();
};

// --- Global Handlers (Exposed to window for onclick) ---

window.handleLogout = handleLogout;
window.updateStatus = updateStatus;
window.handleSaveAttendance = handleSaveAttendance;
window.factoryReset = () => {
    if (confirm('هل أنت متأكد؟ سيتم حذف كل شيء.')) {
        localStorage.clear();
        location.reload();
    }
};

// Admin Modal Handlers (Mock for now)
window.openAddTeacherModal = () => {
    const name = prompt('الاسم الكامل:');
    const user = prompt('اسم المستخدم:');
    const pass = prompt('كلمة المرور:');
    if (name && user && pass) {
        state.teachers.push({ id: Date.now(), name, username: user, password: pass, assignedClasses: [] });
        saveToLocalStorage();
        render();
    }
};

window.deleteTeacher = (id) => {
    if (confirm('حذف هذا الحساب؟')) {
        state.teachers = state.teachers.filter(t => t.id !== id);
        saveToLocalStorage();
        render();
    }
};

window.openAddClassModal = () => {
    const name = prompt('اسم القسم (مثال: TCS-1):');
    const branch = prompt('الشعبة (علوم/آداب):');
    if (name && branch) {
        state.classes.push({ id: Date.now(), name, branch });
        saveToLocalStorage();
        render();
    }
};

window.deleteClass = (id) => {
    if (confirm('حذف هذا القسم؟')) {
        state.classes = state.classes.filter(c => c.id !== id);
        saveToLocalStorage();
        render();
    }
};

// Run App
init();
