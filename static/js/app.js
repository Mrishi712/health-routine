// Frontend SPA Application Logic for Health Routine Tracker

// Global state
let currentUserId = null;
let currentUser = null;
let historyChart = null;
let radarChart = null;

// DOM Elements
const authTab = document.getElementById('auth-tab');
const dashboardTab = document.getElementById('dashboard-tab');
const inputTab = document.getElementById('input-tab');
const settingsTab = document.getElementById('settings-tab');
const mainNav = document.getElementById('main-nav');
const alertBanner = document.getElementById('alert-banner');

// Auth Form wrappers
const loginWrapper = document.getElementById('login-form-wrapper');
const signupWrapper = document.getElementById('signup-form-wrapper');
const btnShowLogin = document.getElementById('btn-show-login');
const btnShowSignup = document.getElementById('btn-show-signup');

// Alert banner close
document.querySelector('.alert-close-btn').addEventListener('click', () => {
    alertBanner.style.display = 'none';
});

// Show alert message
function showAlert(message, type = 'info') {
    alertBanner.className = `alert alert-${type}`;
    document.querySelector('.alert-message').innerHTML = message;
    alertBanner.style.display = 'flex';

    // Auto scroll to alert
    alertBanner.scrollIntoView({ behavior: 'smooth', block: 'nearest' });

    // Auto hide after 5 seconds if success/info
    if (type !== 'danger') {
        setTimeout(() => {
            alertBanner.style.display = 'none';
        }, 5000);
    }
}

// Navigation Tabs Router
function navigateToTab(tabId) {
    // Hide all tabs
    document.querySelectorAll('.tab-content').forEach(tab => {
        tab.classList.add('hidden');
        tab.classList.remove('active');
    });

    // Show active tab
    const activeTab = document.getElementById(tabId);
    if (activeTab) {
        activeTab.classList.remove('hidden');
        activeTab.classList.add('active');
    }

    // Update nav buttons
    document.querySelectorAll('.nav-btn').forEach(btn => {
        if (btn.getAttribute('data-tab') === tabId) {
            btn.classList.add('active');
        } else {
            btn.classList.remove('active');
        }
    });

    // Run actions based on tab navigation
    if (tabId === 'dashboard-tab') {
        fetchProgressData();
    } else if (tabId === 'input-tab') {
        // Set default step goal in form
        if (currentUser && currentUser.default_step_goal) {
            document.getElementById('metric-step-goal').value = currentUser.default_step_goal;
        }
    }
}

// Attach nav buttons click
document.querySelectorAll('.nav-btn[data-tab]').forEach(btn => {
    btn.addEventListener('click', (e) => {
        const tabId = btn.getAttribute('data-tab');
        navigateToTab(tabId);
    });
});

// Toggle between login and signup forms
btnShowLogin.addEventListener('click', () => {
    btnShowLogin.classList.add('active');
    btnShowSignup.classList.remove('active');
    loginWrapper.classList.remove('hidden');
    signupWrapper.classList.add('hidden');
});

btnShowSignup.addEventListener('click', () => {
    btnShowSignup.classList.add('active');
    btnShowLogin.classList.remove('active');
    signupWrapper.classList.remove('hidden');
    loginWrapper.classList.add('hidden');
});

// Interactive slider labels (Healthy meals)
const mealsSlider = document.getElementById('metric-healthy-meals');
function updateSliderLabels() {
    const val = parseInt(mealsSlider.value);
    document.querySelectorAll('.slider-val').forEach(lbl => {
        const lblVal = parseInt(lbl.getAttribute('data-val'));
        if (lblVal === val) {
            lbl.classList.add('active');
        } else {
            lbl.classList.remove('active');
        }
    });
}
mealsSlider.addEventListener('input', updateSliderLabels);
updateSliderLabels();

// Slider label clicking
document.querySelectorAll('.slider-val').forEach(lbl => {
    lbl.addEventListener('click', () => {
        mealsSlider.value = lbl.getAttribute('data-val');
        updateSliderLabels();
    });
});

// Calorie tracking target conditional logic
const caloriesLoggedToggle = document.getElementById('metric-calories-logged');
const caloriesWithinTargetToggle = document.getElementById('metric-calories-within-target');
const calorieTargetWrapper = document.getElementById('calorie-target-wrapper');

caloriesLoggedToggle.addEventListener('change', () => {
    if (caloriesLoggedToggle.checked) {
        calorieTargetWrapper.style.opacity = '1';
        calorieTargetWrapper.style.pointerEvents = 'auto';
    } else {
        calorieTargetWrapper.style.opacity = '0.5';
        calorieTargetWrapper.style.pointerEvents = 'none';
        caloriesWithinTargetToggle.checked = false;
    }
});

// API Calls: Check auth status
async function checkAuthStatus() {
    try {
        const response = await fetch('/api/auth/status');
        const data = await response.json();

        if (data.logged_in) {
            currentUserId = data.user_id;
            currentUser = data.user;
            document.getElementById('user-display-name').innerText = currentUser.display_name;

            // Fill settings profile values
            document.getElementById('settings-display-name').value = currentUser.display_name;
            document.getElementById('settings-step-goal').value = currentUser.default_step_goal;

            // UI state
            authTab.classList.add('hidden');
            mainNav.style.display = 'flex';
            navigateToTab('dashboard-tab');
        } else {
            // Not logged in
            currentUserId = null;
            currentUser = null;
            mainNav.style.display = 'none';
            authTab.classList.remove('hidden');
            navigateToTab('auth-tab');
        }
    } catch (err) {
        console.error('Error checking authentication status:', err);
    }
}

// API Calls: Login
document.getElementById('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const username = document.getElementById('login-username').value;
    const pin = document.getElementById('login-pin').value;

    try {
        const response = await fetch('/api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, pin })
        });
        const data = await response.json();

        if (response.ok) {
            showAlert(data.message, 'success');
            checkAuthStatus();
        } else {
            showAlert(data.message, 'danger');
        }
    } catch (err) {
        showAlert('Network error. Please try again.', 'danger');
    }
});

// API Calls: Sign Up
document.getElementById('signup-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const username = document.getElementById('signup-username').value;
    const display_name = document.getElementById('signup-display-name').value;
    const step_goal = parseInt(document.getElementById('signup-step-goal').value);
    const pin = document.getElementById('signup-pin').value;
    const confirm_pin = document.getElementById('signup-confirm-pin').value;

    if (pin !== confirm_pin) {
        showAlert('PINs do not match.', 'danger');
        return;
    }

    try {
        const response = await fetch('/api/auth/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, display_name, step_goal, pin, confirm_pin })
        });
        const data = await response.json();

        if (response.ok) {
            showAlert(data.message, 'success');
            checkAuthStatus();
        } else {
            showAlert(data.message, 'danger');
        }
    } catch (err) {
        showAlert('Network error. Please try again.', 'danger');
    }
});

// Logout handler
async function handleLogout() {
    try {
        const response = await fetch('/api/auth/logout', { method: 'POST' });
        const data = await response.json();
        showAlert(data.message, 'info');
        checkAuthStatus();
    } catch (err) {
        console.error('Logout error:', err);
    }
}
document.getElementById('nav-logout-btn').addEventListener('click', handleLogout);
document.getElementById('btn-logout-main').addEventListener('click', handleLogout);

// Profile Settings Submit
document.getElementById('profile-settings-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const display_name = document.getElementById('settings-display-name').value;
    const step_goal = parseInt(document.getElementById('settings-step-goal').value);

    try {
        const response = await fetch('/api/settings/update', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ display_name, step_goal })
        });
        const data = await response.json();

        if (response.ok) {
            showAlert(data.message, 'success');
            checkAuthStatus();
        } else {
            showAlert(data.message, 'danger');
        }
    } catch (err) {
        showAlert('Failed to update profile settings.', 'danger');
    }
});

// PIN Change Submit
document.getElementById('change-pin-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const old_pin = document.getElementById('settings-old-pin').value;
    const new_pin = document.getElementById('settings-new-pin').value;
    const confirm_new_pin = document.getElementById('settings-confirm-pin').value;

    if (new_pin !== confirm_new_pin) {
        showAlert('New PINs do not match.', 'danger');
        return;
    }

    try {
        const response = await fetch('/api/settings/change-pin', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ old_pin, new_pin, confirm_new_pin })
        });
        const data = await response.json();

        if (response.ok) {
            showAlert(data.message, 'success');
            document.getElementById('change-pin-form').reset();
        } else {
            showAlert(data.message, 'danger');
        }
    } catch (err) {
        showAlert('Failed to update PIN.', 'danger');
    }
});

// Submit Daily Metrics
document.getElementById('daily-metrics-form').addEventListener('submit', async (e) => {
    e.preventDefault();

    const steps = parseInt(document.getElementById('metric-steps-walked').value);
    const step_goal = parseInt(document.getElementById('metric-step-goal').value);
    const exercise = parseInt(document.getElementById('metric-exercise-minutes').value);
    const meals = parseInt(document.getElementById('metric-healthy-meals').value);
    const learned = document.getElementById('metric-topic-learned').checked;
    const logged = document.getElementById('metric-calories-logged').checked;
    const within_target = document.getElementById('metric-calories-within-target').checked;
    const screen_time = parseInt(document.getElementById('metric-screen-time').value);

    try {
        const response = await fetch('/api/metrics/submit', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                steps,
                step_goal,
                exercise,
                meals,
                learned,
                logged,
                within_target,
                screen_time
            })
        });
        const data = await response.json();

        if (response.ok) {
            showAlert('Daily metrics successfully submitted & calculated!', 'success');
            displayDailyReport(data.report_data, data.report_html);
            navigateToTab('dashboard-tab');
        } else {
            showAlert(data.message || 'Submission failed.', 'danger');
        }
    } catch (err) {
        showAlert('Failed to submit daily metrics.', 'danger');
    }
});

// Display Daily Report in card
function displayDailyReport(reportData, reportHtml) {
    if (!reportData) return;

    document.getElementById('report-placeholder').classList.add('hidden');
    document.getElementById('report-display-container').classList.remove('hidden');

    // Score
    document.getElementById('report-total-score').innerText = reportData.total_score;

    // Categories Progress and Values
    const breakdown = reportData.breakdown;
    const user_input = reportData.user_input;

    // Steps
    const stepsPct = Math.min(100, (breakdown.steps.score / breakdown.steps.max_score) * 100);
    document.getElementById('bar-steps').style.width = `${stepsPct}%`;
    document.getElementById('score-steps').innerText = `${breakdown.steps.score}/${breakdown.steps.max_score}`;
    document.getElementById('desc-steps').innerText = `${user_input.steps_walked.toLocaleString()}/${user_input.step_goal.toLocaleString()} steps`;

    // Exercise
    const exercisePct = Math.min(100, (breakdown.exercise.score / breakdown.exercise.max_score) * 100);
    document.getElementById('bar-exercise').style.width = `${exercisePct}%`;
    document.getElementById('score-exercise').innerText = `${breakdown.exercise.score}/${breakdown.exercise.max_score}`;
    document.getElementById('desc-exercise').innerText = `${user_input.exercise_minutes} mins (need 30+)`;

    // Learning
    const learningPct = Math.min(100, (breakdown.learning.score / breakdown.learning.max_score) * 100);
    document.getElementById('bar-learning').style.width = `${learningPct}%`;
    document.getElementById('score-learning').innerText = `${breakdown.learning.score}/${breakdown.learning.max_score}`;
    document.getElementById('desc-learning').innerText = user_input.topic_learned ? 'Yes' : 'No';

    // Meals
    const mealsPct = Math.min(100, (breakdown.healthy_meals.score / breakdown.healthy_meals.max_score) * 100);
    document.getElementById('bar-meals').style.width = `${mealsPct}%`;
    document.getElementById('score-meals').innerText = `${breakdown.healthy_meals.score}/${breakdown.healthy_meals.max_score}`;
    document.getElementById('desc-meals').innerText = `${user_input.healthy_meals_count}/2 meals`;

    // Calories
    const caloriePct = Math.min(100, (breakdown.calorie_tracking.score / breakdown.calorie_tracking.max_score) * 100);
    document.getElementById('bar-calories').style.width = `${caloriePct}%`;
    document.getElementById('score-calories').innerText = `${breakdown.calorie_tracking.score}/${breakdown.calorie_tracking.max_score}`;

    let calStatus = 'Not Logged';
    if (user_input.calories_logged) {
        calStatus = user_input.calories_within_target ? 'Logged / Within Target' : 'Logged / Out of Target';
    }
    document.getElementById('desc-calories').innerText = calStatus;

    // Screen Time
    if (breakdown.screen_time) {
        const screenTimePct = Math.min(100, (breakdown.screen_time.score / breakdown.screen_time.max_score) * 100);
        document.getElementById('bar-screen-time').style.width = `${screenTimePct}%`;
        document.getElementById('score-screen-time').innerText = `${breakdown.screen_time.score}/${breakdown.screen_time.max_score}`;

        const screenTimeMins = user_input.screen_time_minutes || 0;
        const stHours = Math.floor(screenTimeMins / 60);
        const stMins = screenTimeMins % 60;
        const stTimeStr = stHours > 0 ? `${stHours}h ${stMins}m` : `${stMins}m`;
        document.getElementById('desc-screen-time').innerText = `${stTimeStr} (need < 3h)`;
    }

    // AI Insights Text
    document.getElementById('report-insights-text').innerHTML = reportData.insights.replace(/\n/g, '<br>');
}

// Fetch Progress Data & Render Charts
async function fetchProgressData() {
    try {
        const response = await fetch('/api/metrics/progress');
        const data = await response.json();

        if (!response.ok) {
            console.error('Error fetching progress data:', data.message);
            return;
        }

        // Populate stats cards
        const stats = data.stats;
        document.getElementById('stat-days').innerText = stats.total_days;
        document.getElementById('stat-avg').innerText = stats.total_days > 0 ? stats.avg_score.toFixed(1) : '0.0';
        document.getElementById('stat-best').innerText = stats.best_score;
        document.getElementById('stat-worst').innerText = stats.worst_score;

        // Render Streak Widget
        renderStreakWidget(data.streak);

        // Display today's report if it exists
        if (data.today_report) {
            displayDailyReport(data.today_report, null);
        } else {
            document.getElementById('report-placeholder').classList.remove('hidden');
            document.getElementById('report-display-container').classList.add('hidden');
        }

        // Draw charts
        renderCharts(data.history, data.breakdown);

    } catch (err) {
        console.error('Error loading analytics:', err);
    }
}

// Render Streak HTML Widget
function renderStreakWidget(streakData) {
    const container = document.getElementById('streak-widget');
    if (!streakData) {
        container.innerHTML = '';
        return;
    }

    const current = streakData.current_streak;
    const longest = streakData.longest_streak;

    let emoji = '💪';
    let message = 'Start your streak today!';

    if (current >= 30) {
        emoji = '🔥🔥🔥';
        message = 'Incredible routine!';
    } else if (current >= 14) {
        emoji = '🔥🔥';
        message = 'Amazing consistency!';
    } else if (current >= 7) {
        emoji = '🔥';
        message = 'Great momentum!';
    } else if (current >= 3) {
        emoji = '⭐';
        message = 'Building habits!';
    } else if (current > 0) {
        emoji = '✨';
        message = 'Keep it up!';
    }

    container.innerHTML = `
        <div class="streak-badge-dynamic">
            <span class="streak-fire-icon">${emoji}</span>
            <div class="streak-details">
                <h4>${current} Day Streak</h4>
                <p>${message} (Record: ${longest} Days)</p>
            </div>
        </div>
    `;
}

// Render Chart.js graphs
function renderCharts(history, breakdown) {
    // 1. History line chart
    const historyCtx = document.getElementById('historyChart').getContext('2d');

    // Reverse history to show chronologically from oldest to newest
    const cronHistory = [...history].reverse();

    const labels = cronHistory.map(h => {
        // Format ISO date for readable labels
        const d = new Date(h.date);
        return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    });
    const scores = cronHistory.map(h => h.total_score);

    if (historyChart) {
        historyChart.destroy();
    }

    historyChart = new Chart(historyCtx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [{
                label: 'Daily Score',
                data: scores,
                borderColor: '#3b82f6',
                backgroundColor: 'rgba(59, 130, 246, 0.1)',
                fill: true,
                tension: 0.3,
                borderWidth: 3,
                pointBackgroundColor: '#3b82f6',
                pointHoverRadius: 7,
                pointRadius: 5
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: {
                    callbacks: {
                        label: function (context) {
                            return ` Score: ${context.parsed.y}/100`;
                        }
                    }
                }
            },
            scales: {
                y: {
                    min: 0,
                    max: 100,
                    grid: { color: 'rgba(255, 255, 255, 0.05)' },
                    ticks: { color: '#9ca3af' }
                },
                x: {
                    grid: { display: false },
                    ticks: { color: '#9ca3af' }
                }
            }
        }
    });

    // 2. Category radar chart
    const radarCtx = document.getElementById('radarChart').getContext('2d');

    const categoryLabels = ['Steps', 'Exercise', 'Learning', 'Meals', 'Calorie Track', 'Screen Time'];
    let values = [0, 0, 0, 0, 0, 0];

    if (breakdown && breakdown.length > 0) {
        // Map category performance
        const catMap = {};
        breakdown.forEach(item => {
            const pct = item.max_score > 0 ? (item.score / item.max_score) * 100 : 0;
            catMap[item.category] = pct;
        });

        values = [
            catMap['steps'] || 0,
            catMap['exercise'] || 0,
            catMap['learning'] || 0,
            catMap['healthy_meals'] || 0,
            catMap['calorie_tracking'] || 0,
            catMap['screen_time'] || 0
        ];
    }

    if (radarChart) {
        radarChart.destroy();
    }

    radarChart = new Chart(radarCtx, {
        type: 'radar',
        data: {
            labels: categoryLabels,
            datasets: [{
                data: values,
                backgroundColor: 'rgba(168, 85, 247, 0.2)',
                borderColor: '#a855f7',
                borderWidth: 2,
                pointBackgroundColor: '#a855f7',
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false }
            },
            scales: {
                r: {
                    angleLines: { color: 'rgba(255, 255, 255, 0.08)' },
                    grid: { color: 'rgba(255, 255, 255, 0.08)' },
                    pointLabels: {
                        color: '#9ca3af',
                        font: { size: 11, family: 'Plus Jakarta Sans' }
                    },
                    ticks: {
                        color: '#9ca3af',
                        backdropColor: 'transparent',
                        showLabelBackdrop: false
                    },
                    min: 0,
                    max: 100
                }
            }
        }
    });
}

// Initial status check
checkAuthStatus();
