<?php
declare(strict_types=1);

namespace Masar\Controllers;

use Masar\Core\Controller;
use Masar\Core\I18n;
use Masar\Core\Security;
use Masar\Models\UserModel;

final class AuthController extends Controller
{
    public function landing(): void
    {
        if ($this->currentUser()) {
            $this->redirect('dashboard');
        }
        $this->render('landing', [
            'pageTitle' => I18n::t('brandFull', $this->locale()),
        ]);
    }

    public function auth(): void
    {
        if ($this->currentUser()) {
            $this->redirect('dashboard');
        }
        $mode = ($_GET['mode'] ?? 'login') === 'register' ? 'register' : 'login';
        $this->render('auth', [
            'mode' => $mode,
            'pageTitle' => I18n::t($mode === 'register' ? 'register' : 'login', $this->locale()),
        ]);
    }

    public function login(): void
    {
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
            $this->redirect('auth');
        }
        $this->verifyPostCsrf();
        $ipKey = (string)($_SERVER['REMOTE_ADDR'] ?? '127.0.0.1');
        if (!Security::checkRateLimit($this->pdo, $ipKey, 'login', 15, 15)) {
            $_SESSION['flash_error'] = I18n::errorText('rate_limited', $this->locale());
            $this->redirect('auth');
        }

        $email = trim((string)($_POST['email'] ?? ''));
        $password = (string)($_POST['password'] ?? '');
        $users = new UserModel($this->pdo);
        $user = $users->findByEmail($email);

        if (!$user || !Security::verifyPassword($password, $user['password_hash'])) {
            $_SESSION['flash_error'] = I18n::errorText('invalid_credentials', $this->locale());
            $this->redirect('auth');
        }
        if ($user['status'] !== 'active') {
            $_SESSION['flash_error'] = I18n::errorText('account_suspended', $this->locale());
            $this->redirect('auth');
        }

        session_regenerate_id(true);
        $_SESSION['locale'] = $user['locale'];

        if ($user['role'] === 'super_admin') {
            $_SESSION['user_id'] = (int)$user['id'];
            $_SESSION['session_version'] = (int)$user['session_version'];
            $_SESSION['mfa_verified'] = 1;
            $this->redirect('admin');
        }

        $_SESSION['user_id'] = (int)$user['id'];
        $_SESSION['session_version'] = (int)$user['session_version'];
        $_SESSION['mfa_verified'] = 1;
        $this->redirect('dashboard');
    }

    public function adminMfa(): void
    {
        $this->redirect('auth');
    }

    public function register(): void
    {
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
            $this->redirect('auth&mode=register');
        }
        $this->verifyPostCsrf();
        $ipKey = (string)($_SERVER['REMOTE_ADDR'] ?? '127.0.0.1');
        if (!Security::checkRateLimit($this->pdo, $ipKey, 'register', 10, 15)) {
            $_SESSION['flash_error'] = I18n::errorText('rate_limited', $this->locale());
            $this->redirect('auth&mode=register');
        }

        $fullName = trim((string)($_POST['full_name'] ?? ''));
        $email = strtolower(trim((string)($_POST['email'] ?? '')));
        $password = (string)($_POST['password'] ?? '');
        $confirm = (string)($_POST['confirm_password'] ?? '');
        $terms = !empty($_POST['accept_terms']);

        if (mb_strlen($fullName, 'UTF-8') < 2 || mb_strlen($fullName, 'UTF-8') > 160) {
            $_SESSION['flash_error'] = I18n::errorText('invalid_full_name', $this->locale());
            $this->redirect('auth&mode=register');
        }
        if ($email === '' || strlen($email) > 190 || filter_var($email, FILTER_VALIDATE_EMAIL) === false) {
            $_SESSION['flash_error'] = I18n::errorText('invalid_email', $this->locale());
            $this->redirect('auth&mode=register');
        }
        if (!$terms) {
            $_SESSION['flash_error'] = I18n::errorText('terms_acceptance_required', $this->locale());
            $this->redirect('auth&mode=register');
        }
        if ($password !== $confirm) {
            $_SESSION['flash_error'] = I18n::errorText('password_mismatch', $this->locale());
            $this->redirect('auth&mode=register');
        }
        $pwErr = Security::validatePassphrase($password);
        if ($pwErr !== null) {
            $_SESSION['flash_error'] = I18n::errorText($pwErr, $this->locale());
            $this->redirect('auth&mode=register');
        }

        $users = new UserModel($this->pdo);
        if ($users->findByEmail($email)) {
            $_SESSION['flash_error'] = I18n::errorText('email_already_exists', $this->locale());
            $this->redirect('auth&mode=register');
        }

        $uid = $users->createStudent($fullName, $email, Security::hashPassword($password), $this->locale());
        session_regenerate_id(true);
        $_SESSION['user_id'] = $uid;
        $_SESSION['session_version'] = 1;
        $_SESSION['mfa_verified'] = 1;
        $this->redirect('onboarding');
    }

    public function logout(): void
    {
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
            $this->redirect($this->currentUser() ? 'dashboard' : 'landing');
        }
        $this->verifyPostCsrf();
        $_SESSION = [];
        session_destroy();
        $this->redirect('landing');
    }
}
