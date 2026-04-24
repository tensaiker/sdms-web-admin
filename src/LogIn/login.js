// 1. Password Toggle Logic
const togglePassword = document.getElementById('togglePassword');
const passwordInput = document.getElementById('password');

if (togglePassword) {
    togglePassword.addEventListener('click', function() {
        const type = passwordInput.getAttribute('type') === 'password' ? 'text' : 'password';
        passwordInput.setAttribute('type', type);
        this.textContent = type === 'password' ? '👁️' : '🙈';
    });
}

// 2. Lockout Variables
let failedAttempts = 0;
let isLockedOut = false;
const MAX_ATTEMPTS = 3;

// ✅ API CONFIGURATION (Update this link if your Ngrok restarts)
const API_BASE = 'https://railway-hurray-uncurled.ngrok-free.dev/api';

// 3. Form Submission with Database Integration
const loginForm = document.querySelector('form');

loginForm.addEventListener('submit', async (e) => {
    e.preventDefault(); 

    if (isLockedOut) return;

    const userEl = document.getElementById('username');
    const passEl = document.getElementById('password');
    const userVal = userEl.value;
    const passVal = passEl.value;
    
    const usernameError = document.getElementById('username-error');
    const passwordError = document.getElementById('password-error');

    // Reset UI states
    userEl.classList.remove('error-border');
    passEl.classList.remove('error-border');
    usernameError.style.display = 'none';
    passwordError.style.display = 'none';
    
    // Check for empty fields
    if (userVal === "" || passVal === "") {
        if (userVal === "") {
            userEl.classList.add('error-border');
            usernameError.style.display = 'block';
            usernameError.textContent = 'Please enter a username';
        }
        if (passVal === "") {
            passEl.classList.add('error-border');
            passwordError.style.display = 'block';
            passwordError.textContent = 'Please enter a password';
        }
        return;
    }

    const MIN_LENGTH = 6;
    const MAX_LENGTH = 30; // Increased to 30 for email support

    if (userVal.length < MIN_LENGTH || userVal.length > MAX_LENGTH) {
        userEl.classList.add('error-border');
        usernameError.style.display = 'block';
        usernameError.textContent = `Username must be between ${MIN_LENGTH} and ${MAX_LENGTH} characters`;
        return;
    }

    if (passVal.length < MIN_LENGTH) {
        passEl.classList.add('error-border');
        passwordError.style.display = 'block';
        passwordError.textContent = `Password must be at least ${MIN_LENGTH} characters`;
        return;
    }
    
    try {
        // ✅ UPDATED: Calling the database via Ngrok Tunnel
        const response = await fetch(`${API_BASE}/login`, {
            method: 'POST',
            headers: { 
                'Content-Type': 'application/json',
                'ngrok-skip-browser-warning': 'true' // ✅ BYPASSES NGROK WARNING PAGE
            },
            body: JSON.stringify({ username: userVal, password: passVal })
        });

        const data = await response.json();

        if (response.ok && data.success) {
            // SUCCESS: Admin verified by backend
            
            // Store admin info in localStorage
            localStorage.setItem('isAdmin', 'true');
            localStorage.setItem('adminId', data.user.id);
            localStorage.setItem('adminEmail', data.user.email);
            localStorage.setItem('adminRole', data.user.role);
            localStorage.setItem('loginTime', new Date().toISOString());
            localStorage.setItem('adminUser', JSON.stringify(data.user));
            
            failedAttempts = 0;
            
            // Redirect to Admin Dashboard
            window.location.href = '../monitoring/admin.html';
        } else {
            // FAILURE: Handle Invalid Credentials
            failedAttempts++;
            userEl.classList.add('error-border');
            passEl.classList.add('error-border');
            usernameError.style.display = 'block';
            usernameError.textContent = data.error || 'Invalid login credentials';

            if (failedAttempts >= MAX_ATTEMPTS) {
                handleLockedOut();
            }
        }
    } catch (err) {
        // Handle Server Offline (Triggered when Ngrok link is wrong or server is down)
        usernameError.style.display = 'block';
        usernameError.textContent = 'Server is currently offline. Please try again later.';
        console.error('Login error:', err);
    }
});

// 4. Lockout Handler
function handleLockedOut() {
    isLockedOut = true;
    const userEl = document.getElementById('username');
    const passEl = document.getElementById('password');
    const submitBtn = document.querySelector('button[type="submit"]');
    const usernameError = document.getElementById('username-error');

    userEl.disabled = true;
    passEl.disabled = true;
    submitBtn.disabled = true;
    submitBtn.style.opacity = '0.5';

    let timeLeft = 60;
    usernameError.style.display = 'block';

    const countdown = setInterval(() => {
        timeLeft--;
        usernameError.textContent = `Too many failed attempts. Try again in ${timeLeft} seconds.`;

        if (timeLeft <= 0) {
            clearInterval(countdown);
            isLockedOut = false;
            failedAttempts = 0;

            userEl.disabled = false;
            passEl.disabled = false;
            submitBtn.disabled = false;
            submitBtn.style.opacity = '1';
            usernameError.style.display = 'none';
        }
    }, 1000);
}