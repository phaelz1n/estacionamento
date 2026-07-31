const loginForm = document.getElementById('loginForm');
const cpfInput = document.getElementById('cpfInput');
const statusMessage = document.getElementById('statusMessage');
const btnLogin = document.getElementById('btnLogin');

// CPF mask
cpfInput.addEventListener('input', (e) => {
    let v = e.target.value.replace(/\D/g, '');
    if (v.length > 11) v = v.slice(0, 11);
    if (v.length > 9)      v = v.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
    else if (v.length > 6) v = v.replace(/(\d{3})(\d{3})(\d{3})/,        '$1.$2.$3');
    else if (v.length > 3) v = v.replace(/(\d{3})(\d{3})/,               '$1.$2');
    e.target.value = v;
});

function showMessage(msg, type) {
    statusMessage.textContent = msg;
    statusMessage.className = `toast show ${type}`;
    setTimeout(() => { statusMessage.className = 'toast'; }, 5000);
}

loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    btnLogin.disabled = true;
    btnLogin.textContent = 'Verificando...';

    try {
        const res = await fetch('/api/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ cpf: cpfInput.value })
        });
        const data = await res.json();

        if (res.ok) {
            localStorage.setItem('driver', JSON.stringify(data.driver));
            if (data.adminToken) {
                localStorage.setItem('adminToken', data.adminToken);
                localStorage.setItem('adminName', data.driver.name);
            }
            // Log the login event
            fetch('/api/log', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: data.driver.isOperator ? 'operator_login' : 'driver_login',
                    name: data.driver.name,
                    cpf: data.driver.cpf
                })
            });
            showMessage('Bem-vindo! Redirecionando...', 'success');
            setTimeout(() => { window.location.href = '/driver.html'; }, 800);
        } else {
            showMessage(data.error, 'error');
            btnLogin.disabled = false;
            btnLogin.textContent = 'Entrar';
        }
    } catch (err) {
        showMessage('Erro de conexão. Tente novamente.', 'error');
        btnLogin.disabled = false;
        btnLogin.textContent = 'Entrar';
    }
});
