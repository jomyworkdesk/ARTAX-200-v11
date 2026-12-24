import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeftRight, ArrowRight, ArrowUpRight, Database, Lock, User, X } from 'lucide-react';
import Select from 'react-select';
import { API_BASE_URL, apiFetch } from '../services/apiService';
import { clearSessionItems, setSessionItem } from '../services/sessionStorageService';
import invoiceArt from '../assets/sign-in-invoice.svg';
import '../Styles/SignIn.css';

const artaxEdition = import.meta.env.VITE_ARTAX_EDITION?.trim() || '200';
const productName = `ARTAX-${artaxEdition}`;

const getLoginErrorMessage = (data) => {
  if (Array.isArray(data?.errors) && data.errors.length > 0) {
    return data.errors[0];
  }

  return data?.message || 'Login failed';
};

const Login = () => {
  const navigate = useNavigate();
  const [databases, setDatabases] = useState([]);
  const [selectedDatabase, setSelectedDatabase] = useState(null);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isFetchingDatabases, setIsFetchingDatabases] = useState(false);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    const previousTitle = document.title;
    document.title = productName;
    return () => {
      document.title = previousTitle;
    };
  }, []);

  const showToast = (type, message) => {
    setToast({ type, message });
    if (type === 'success') {
      setTimeout(() => setToast(null), 3000);
    }
  };

  useEffect(() => {
    const fetchDatabases = async () => {
      setIsFetchingDatabases(true);
      try {
        const response = await apiFetch(`${API_BASE_URL}/databases`, { auth: false });
        const data = await response.json();

        if (!response.ok || !data.success) {
          throw new Error(data.message || 'Failed to fetch databases');
        }

        setDatabases((data.data || [])
          .map((database) => database.DatabaseName || database.name)
          .filter(Boolean)
          .map((databaseName) => ({
            value: databaseName,
            label: databaseName
          })));
      } catch (fetchError) {
        showToast('error', fetchError.message || 'Failed to load database list');
      } finally {
        setIsFetchingDatabases(false);
      }
    };

    fetchDatabases();
  }, []);

  const getCurrentPosition = () =>
    new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error('Geolocation is not supported'));
        return;
      }

      navigator.geolocation.getCurrentPosition(resolve, reject, {
        enableHighAccuracy: false,
        timeout: 5000,
        maximumAge: 300000
      });
    });

  const getLocationMetadata = async () => {
    const metadata = {
      Browser: navigator.userAgent || null,
      Country: null,
      City: null,
      Latitude: null,
      Longitude: null
    };

    try {
      const geoResponse = await fetch('https://ipwho.is/');
      const geoData = await geoResponse.json();

      if (geoResponse.ok && geoData?.success !== false) {
        metadata.Country = geoData.country || null;
        metadata.City = geoData.city || null;
        metadata.Latitude = typeof geoData.latitude === 'number' ? geoData.latitude : null;
        metadata.Longitude = typeof geoData.longitude === 'number' ? geoData.longitude : null;
      }
    } catch (error) {
      // Fall back to browser geolocation when IP lookup is unavailable.
    }

    if (metadata.Latitude === null || metadata.Longitude === null) {
      try {
        const position = await getCurrentPosition();
        metadata.Latitude = position.coords.latitude;
        metadata.Longitude = position.coords.longitude;
      } catch (error) {
        // Login should continue even if location permission is denied.
      }
    }

    return metadata;
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setToast(null);

    if (!selectedDatabase) {
      showToast('error', 'Please select a database');
      return;
    }

    setIsLoading(true);

    try {
      const locationMetadata = await getLocationMetadata();
      const response = await apiFetch(`${API_BASE_URL}/login`, {
        method: "POST",
        auth: false,
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          DatabaseName: selectedDatabase.value,
          UserName: username,
          Password: password,
          ...locationMetadata
        })
      });
      const data = await response.json().catch(() => ({}));

      if (response.ok && data.success) {
        clearSessionItems();

        if (data.data?.LoginType === 'ArtaxPortal') {
          const portalName = String(data.data.Name || data.data.name || data.data.UserName || username).trim();
          setSessionItem("ArtaxPortalToken", data.data.token);
          setSessionItem("ArtaxPortalSessionId", data.data.SessionId);
          setSessionItem("ArtaxPortalUserName", data.data.UserName || username);
          setSessionItem("ArtaxPortalName", portalName);
          setSessionItem("ArtaxPortalClientCode", data.data.ClientCode);
          showToast('success', data.message || 'Artax Portal login successful');
          setTimeout(() => navigate('/artax-portal'), 1000);
          return;
        }

        setSessionItem("token", data.data.token);
        setSessionItem("SessionId", data.data.SessionId);
        setSessionItem("UserName", data.data.UserName || username);
        setSessionItem("DatabaseName", data.data.DatabaseName || selectedDatabase.value);
        setSessionItem("RoleId", data.data.RoleId);
        setSessionItem("AgentId", data.data.AgentId);
        showToast('success', data.message || 'Login successful');
        setTimeout(() => navigate('/'), 1000);
      } else {
        showToast('error', getLoginErrorMessage(data));
      }
    } catch (error) {
      console.error(error);
      showToast('error', "Error connecting to server");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <main className="sign-in">
      <aside className="sign-in-hero">
        <img className="sign-in-art" src={invoiceArt} alt="" />
        <div className="sign-in-intro">
          <h2>UAE <span>e-invoicing</span></h2>
          <p>Sage ERP <ArrowLeftRight size={18} aria-label="connects to" /> UAE Peppol network</p>
        </div>
      </aside>

      <section className="sign-in-panel" aria-labelledby="sign-in-title">
        <form className="sign-in-form" onSubmit={handleLogin}>
          <header>
            <img className="sign-in-logo" src="/logo1.png" alt="ARTAX" />
            <h1 id="sign-in-title">Sign in to <span>{productName}</span></h1>
            <p>Select your database and enter your credentials.</p>
          </header>

          {toast && (
            <div
              className={`sign-in-message sign-in-${toast.type}`}
              role={toast.type === 'success' ? 'status' : 'alert'}
            >
              <span>{toast.message}</span>
              <button type="button" onClick={() => setToast(null)} aria-label="Dismiss message">
                <X size={16} />
              </button>
            </div>
          )}

          <div className="sign-in-field">
            <label htmlFor="database">Database</label>
            <div className="sign-in-control">
              <Database size={18} aria-hidden="true" />
              <Select
                inputId="database"
                options={databases}
                value={selectedDatabase}
                onChange={setSelectedDatabase}
                placeholder={isFetchingDatabases ? 'Loading databases…' : 'Select a database'}
                classNamePrefix="sign-in-db"
                unstyled
                components={{ LoadingIndicator: null, IndicatorSeparator: null }}
                menuPlacement="auto"
                menuShouldScrollIntoView={false}
                isSearchable
                isLoading={isFetchingDatabases}
              />
            </div>
          </div>

          <div className="sign-in-field">
            <label htmlFor="username">Username</label>
            <div className="sign-in-control">
              <User size={18} aria-hidden="true" />
              <input
                type="text"
                id="username"
                autoComplete="username"
                placeholder="Enter your username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="sign-in-field">
            <label htmlFor="password">Password</label>
            <div className="sign-in-control">
              <Lock size={18} aria-hidden="true" />
              <input
                type="password"
                id="password"
                autoComplete="current-password"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
          </div>

          <button
            type="submit"
            className="sign-in-submit"
            disabled={isLoading || !selectedDatabase}
            aria-busy={isLoading}
          >
            {isLoading ? 'Signing in…' : 'Sign in'}
            {!isLoading && <ArrowRight size={19} aria-hidden="true" />}
          </button>
        </form>

        <a className="sign-in-company" href="https://alroman.com/" target="_blank" rel="noreferrer">
          Al Roman Technologies LLC <ArrowUpRight size={14} aria-hidden="true" />
        </a>
      </section>
    </main>
  );
};

export default Login;
