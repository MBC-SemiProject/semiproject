import { useState } from 'react';
import Sidebar from './components/Sidebar';
import LoginPage from './auth/LoginPage';
import SignupPage from './auth/SignupPage';
import CategoryTopItemsSection from './Categori_Visual/CategoryTopItemsSection';
import DemandForecasting from './Demand_Forecasting/Demand_Forecasting';
import JinStockList from './jin/JinStockList';
import Dashboard from './routher/Dashboard';
import Inventory_Transactions from './Inventory_Transactions/Inventory_Transactions';
import Sales from './Sales/Sales';
import Prediction from './Prediction/Prediction';
import './App.css';

const USER_STORAGE_KEY = 'currentUser';

function loadStoredUser() {
  try {
    return JSON.parse(localStorage.getItem(USER_STORAGE_KEY) || 'null');
  } catch {
    return null;
  }
}

function App() {
  const [currentUser, setCurrentUser] = useState(loadStoredUser);
  const [authView, setAuthView] = useState('login');
  const [activeTab, setActiveTab] = useState('dashboard');
  const [toasts, setToasts] = useState([]);

  const showToast = (message, type = 'success') => {
    const id = Date.now();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3000);
  };

  const handleLoginSuccess = (user) => {
    setCurrentUser(user);
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
  };

  const handleLogout = () => {
    setCurrentUser(null);
    localStorage.removeItem(USER_STORAGE_KEY);
  };

  if (!currentUser) {
    return (
      <>
        <div className="toast-container">
          {toasts.map((t) => (
            <div key={t.id} className={`toast-item ${t.type}`}>{t.message}</div>
          ))}
        </div>
        {authView === 'login' ? (
          <LoginPage
            onLoginSuccess={handleLoginSuccess}
            switchToSignup={() => setAuthView('signup')}
            showToast={showToast}
          />
        ) : (
          <SignupPage
            switchToLogin={() => setAuthView('login')}
            showToast={showToast}
          />
        )}
      </>
    );
  }

  return (
    <div className="app-layout">
      <Sidebar
        currentUser={currentUser}
        onLogout={handleLogout}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
      />
      <div className="main-content">
        <header className="top-header">
          <h2 style={{ fontSize: '1.1rem', fontWeight: 700, textTransform: 'capitalize' }}> LogisticsFlow</h2>
          <span
            style={{
              fontSize: '0.75rem',
              color: '#34d399',
              backgroundColor: 'rgba(16, 185, 129, 0.1)',
              padding: '0.25rem 0.75rem',
              borderRadius: '9999px',
              border: '1px solid rgba(16, 185, 129, 0.3)',
            }}
          >
            {currentUser.name} ({currentUser.department}) 접속중
          </span>
        </header>

        <main style={{ padding: '1.5rem', maxWidth: '1200px', width: '100%', margin: '0 auto' }}>
          {activeTab === 'dashboard' &&
            <div className="space-y-6">
              <JinStockList />
              <Dashboard />
              <Prediction />
            </div>}
          {activeTab === 'forecasting' && (
            <div className="space-y-6">
              <DemandForecasting
                currentUserId={currentUser?.user_id ?? currentUser?.id ?? null}
              />
              <CategoryTopItemsSection />
            </div>
          )}
          {activeTab === 'items' &&
            <div className="space-y-6">
              <Inventory_Transactions
                currentUserId={currentUser.user_id}
                currentUserName={currentUser.name}
              />
            </div>}
          {activeTab === 'financials' &&
            <Sales />
          }
        </main>
      </div>
    </div>
  );
}

export default App;