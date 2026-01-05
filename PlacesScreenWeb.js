import React, { useState, useEffect, useRef, useMemo } from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMap, Circle } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

// Firebase Imports
import { db, auth } from './firebaseConfig';
import { 
  collection, addDoc, updateDoc, deleteDoc, 
  doc, onSnapshot, query, orderBy, serverTimestamp 
} from 'firebase/firestore';

// Marker Icon Fixes
import icon from 'leaflet/dist/images/marker-icon.png';
import iconShadow from 'leaflet/dist/images/marker-shadow.png';
let DefaultIcon = L.icon({
  iconUrl: icon, shadowUrl: iconShadow,
  iconSize: [25, 41], iconAnchor: [12, 41],
});
L.Marker.prototype.options.icon = DefaultIcon;

// --- CONSTANTS ---
const CATEGORIES = ['Restaurant', 'Café', 'Bar', 'Park', 'Museum', 'Shopping', 'Hotel', 'Landmark', 'Beach', 'Other'];
const CUISINES = ['Italian', 'Mexican', 'Chinese', 'Japanese', 'Thai', 'Indian', 'French', 'American', 'Mediterranean', 'Korean', 'Vietnamese', 'Other'];
const PRICE_RANGES = ['$', '$$', '$$$', '$$$$'];
const DATE_SPOT_TYPES = [
  { label: 'Regular Place', value: 'regular', emoji: '📍' },
  { label: 'First Date', value: 'first_date', emoji: '💕' },
  { label: 'Anniversary Spot', value: 'anniversary', emoji: '🎉' },
  { label: 'Special Memory', value: 'special', emoji: '💫' },
  { label: 'Proposal Location', value: 'proposal', emoji: '💍' },
];

const userIcon = L.divIcon({
  className: 'user-location-dot',
  html: `<div style="background-color: #2196F3; width: 15px; height: 15px; border-radius: 50%; border: 3px solid white; box-shadow: 0 0 10px rgba(0,0,0,0.3);"></div>`,
  iconSize: [21, 21],
});

const calculateDistance = (lat1, lon1, lat2, lon2) => {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
};

const MapController = ({ center, zoom }) => {
  const map = useMap();
  useEffect(() => { if (center) map.setView(center, zoom); }, [center, zoom, map]);
  return null;
};

const PlacesScreenWeb = () => {
  const [savedPlaces, setSavedPlaces] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [userLocation, setUserLocation] = useState(null);
  const [isSortByDistance, setIsSortByDistance] = useState(false);
  const [showMobileList, setShowMobileList] = useState(true); // Mobile: toggle list/map
  
  const [filters, setFilters] = useState({ category: 'All', cuisine: 'All', price: 'All', type: 'All' });
  const [searchTerm, setSearchTerm] = useState('');
  const [showFilters, setShowFilters] = useState(false); // Mobile filter panel

  const [editingPlace, setEditingPlace] = useState(null);
  const [formData, setFormData] = useState({
    name: '', category: '', cuisine: '', price: '', notes: '', type: 'regular', isSurprise: false
  });
  const [selectedLocation, setSelectedLocation] = useState(null);

  const [mapView, setMapView] = useState({ center: [-34.9285, 138.6007], zoom: 12 });
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);

  const currentUserId = auth.currentUser?.uid;

  useEffect(() => {
    const q = query(collection(db, 'savedPlaces'), orderBy('dateAdded', 'desc'));
    const unsubscribe = onSnapshot(q, (snap) => {
      setSavedPlaces(snap.docs.map(doc => ({ id: doc.id, ...doc.data() })));
      setLoading(false);
    });
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition((pos) => {
        setUserLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      });
    }
    return () => unsubscribe();
  }, []);

  const handleSearchPlaces = async (val) => {
    setSearchQuery(val);
    if (val.length < 3) return setSearchResults([]);
    const boxSize = 0.5;
    const viewbox = `${mapView.center[1] - boxSize},${mapView.center[0] + boxSize},${mapView.center[1] + boxSize},${mapView.center[0] - boxSize}`;
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(val)}&viewbox=${viewbox}&bounded=0&countrycodes=au&limit=5`);
      setSearchResults(await res.json());
    } catch (e) { console.error(e); }
  };

  const handleSave = async () => {
    if (!formData.name || !selectedLocation) return alert("Missing info");
    const payload = {
      ...formData,
      lat: parseFloat(selectedLocation.lat), lng: parseFloat(selectedLocation.lng), address: selectedLocation.address,
      addedBy: currentUserId, dateAdded: editingPlace ? editingPlace.dateAdded : new Date().toISOString(),
      lastUpdated: serverTimestamp(), visited: editingPlace?.visited || false
    };
    editingPlace ? await updateDoc(doc(db, 'savedPlaces', editingPlace.id), payload) : await addDoc(collection(db, 'savedPlaces'), payload);
    closeModal();
  };

  const handleDelete = async (e, id) => {
    e.stopPropagation();
    if (window.confirm("Delete this memory?")) await deleteDoc(doc(db, 'savedPlaces', id));
  };

  const toggleVisited = async (e, p) => {
    e.stopPropagation();
    await updateDoc(doc(db, 'savedPlaces', p.id), { visited: !p.visited });
  };

  const closeModal = () => {
    setShowAddModal(false); setEditingPlace(null); setSelectedLocation(null);
    setFormData({ name: '', category: '', cuisine: '', price: '', notes: '', type: 'regular', isSurprise: false });
  };

  const filteredPlaces = useMemo(() => {
    let list = savedPlaces.filter(p => {
      const matchCat = filters.category === 'All' || p.category === filters.category;
      const matchCui = filters.cuisine === 'All' || p.cuisine === filters.cuisine;
      const matchPri = filters.price === 'All' || p.price === filters.price;
      const matchTyp = filters.type === 'All' || p.type === filters.type;
      const matchSearch = p.name.toLowerCase().includes(searchTerm.toLowerCase());
      const hideSurprise = p.isSurprise && p.addedBy !== currentUserId;
      return matchCat && matchCui && matchPri && matchTyp && matchSearch && !hideSurprise;
    });

    if (isSortByDistance && userLocation) {
      list.sort((a, b) => calculateDistance(userLocation.lat, userLocation.lng, a.lat, a.lng) - calculateDistance(userLocation.lat, userLocation.lng, b.lat, b.lng));
    }
    return list;
  }, [savedPlaces, filters, searchTerm, currentUserId, isSortByDistance, userLocation]);

  const runRoulette = () => {
    const unvisited = filteredPlaces.filter(p => !p.visited);
    if (unvisited.length === 0) return alert("No unvisited places in list!");
    const winner = unvisited[Math.floor(Math.random() * unvisited.length)];
    setMapView({ center: [winner.lat, winner.lng], zoom: 18 });
    setShowMobileList(false); // Switch to map on mobile
    alert(`🎲 Roulette chose: ${winner.name}!`);
  };

  return (
    <div style={styles.appContainer}>
      {/* Mobile Header */}
      <div style={styles.mobileHeader}>
        <h2 style={styles.mobileTitle}>Our Places 💖</h2>
        <div style={styles.mobileHeaderBtns}>
          <button onClick={runRoulette} style={styles.headerIconBtn} title="Random Pick">🎲</button>
          <button 
            onClick={() => userLocation && setMapView({center:[userLocation.lat, userLocation.lng], zoom:15})} 
            style={styles.headerIconBtn}
            title="My Location"
          >
            📍
          </button>
        </div>
      </div>

      {/* Mobile Toggle: List/Map */}
      <div style={styles.mobileToggle}>
        <button 
          style={{...styles.toggleBtn, ...(showMobileList ? styles.toggleBtnActive : {})}}
          onClick={() => setShowMobileList(true)}
        >
          📋 List
        </button>
        <button 
          style={{...styles.toggleBtn, ...(!showMobileList ? styles.toggleBtnActive : {})}}
          onClick={() => setShowMobileList(false)}
        >
          🗺️ Map
        </button>
      </div>

      {/* Sidebar (Desktop) / List View (Mobile) */}
      <div style={{
        ...styles.sidebar,
        display: window.innerWidth <= 768 ? (showMobileList ? 'flex' : 'none') : 'flex'
      }}>
        <div style={styles.searchAndFilters}>
          <input 
            style={styles.mainSearch} 
            placeholder="Search places..." 
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)} 
          />
          
          <button 
            style={styles.filterToggleBtn}
            onClick={() => setShowFilters(!showFilters)}
          >
            {showFilters ? '✕ Close Filters' : '🎚️ Filters'}
          </button>

          {showFilters && (
            <div style={styles.filterPanel}>
              <select 
                style={styles.select} 
                value={filters.category} 
                onChange={e => setFilters({...filters, category: e.target.value})}
              >
                <option value="All">All Categories</option>
                {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
              </select>

              <select 
                style={styles.select} 
                value={filters.type} 
                onChange={e => setFilters({...filters, type: e.target.value})}
              >
                <option value="All">All Types</option>
                {DATE_SPOT_TYPES.map(t => <option key={t.value} value={t.value}>{t.emoji} {t.label}</option>)}
              </select>

              <select 
                style={styles.select} 
                value={filters.price} 
                onChange={e => setFilters({...filters, price: e.target.value})}
              >
                <option value="All">All Prices</option>
                {PRICE_RANGES.map(p => <option key={p} value={p}>{p}</option>)}
              </select>

              <button 
                onClick={() => setIsSortByDistance(!isSortByDistance)} 
                style={{
                  ...styles.select, 
                  background: isSortByDistance ? '#2196F3' : '#fff', 
                  color: isSortByDistance ? '#fff' : '#333',
                  fontWeight: isSortByDistance ? 'bold' : 'normal'
                }}
              >
                {isSortByDistance ? "📏 Sorted by Distance" : "📏 Sort by Distance"}
              </button>
            </div>
          )}
        </div>

        <div style={styles.placeList}>
          {filteredPlaces.length === 0 && (
            <div style={styles.emptyState}>
              <div style={{fontSize: '48px', marginBottom: '10px'}}>📍</div>
              <div style={{fontSize: '16px', fontWeight: 'bold', marginBottom: '5px'}}>No places yet</div>
              <div style={{fontSize: '14px', color: '#888'}}>Search the map to add your first spot!</div>
            </div>
          )}
          
          {filteredPlaces.map(p => {
            const dist = userLocation ? calculateDistance(userLocation.lat, userLocation.lng, p.lat, p.lng).toFixed(1) : null;
            return (
              <div 
                key={p.id} 
                style={{
                  ...styles.card, 
                  borderLeft: p.visited ? '5px solid #4CAF50' : '5px solid #ff4b6e'
                }} 
                onClick={() => {
                  setMapView({center: [p.lat, p.lng], zoom: 16});
                  setShowMobileList(false); // Switch to map on mobile
                }}
              >
                <div style={styles.cardHeader}>
                  <span style={styles.cardTitle}>{p.name}</span>
                  <span style={{fontSize: '20px'}}>{DATE_SPOT_TYPES.find(t => t.value === p.type)?.emoji}</span>
                </div>
                <div style={styles.cardSub}>
                  {p.category} {p.cuisine && `• ${p.cuisine}`} • {p.price}
                  {dist && <span style={{color: '#2196F3', fontWeight: 'bold'}}> • {dist}km</span>}
                </div>
                {p.notes && <div style={styles.cardNotes}>"{p.notes}"</div>}
                
                <div style={styles.cardActions}>
                  <button 
                    style={{
                      ...styles.miniBtn,
                      color: p.visited ? '#4CAF50' : '#666',
                      fontWeight: p.visited ? 'bold' : 'normal'
                    }} 
                    onClick={(e) => toggleVisited(e, p)}
                  >
                    {p.visited ? "✓ Visited" : "Mark Visited"}
                  </button>
                  <button 
                    style={styles.miniBtn} 
                    onClick={(e) => { 
                      e.stopPropagation(); 
                      setEditingPlace(p); 
                      setFormData(p); 
                      setSelectedLocation(p); 
                      setShowAddModal(true); 
                    }}
                  >
                    ✏️ Edit
                  </button>
                  <button 
                    style={{...styles.miniBtn, color: '#ff4b6e'}} 
                    onClick={(e) => handleDelete(e, p.id)}
                  >
                    🗑️ Delete
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Map Area */}
      <div style={{
        ...styles.mapArea,
        display: window.innerWidth <= 768 ? (showMobileList ? 'none' : 'block') : 'block'
      }}>
        <div style={styles.mapSearchContainer}>
          <input 
            style={styles.mapSearchInput} 
            placeholder="Search map..." 
            value={searchQuery} 
            onChange={(e) => handleSearchPlaces(e.target.value)} 
          />
          {searchResults.length > 0 && (
            <div style={styles.dropdown}>
              {searchResults.map((r, i) => (
                <div 
                  key={i} 
                  style={styles.dropdownItem} 
                  onClick={() => {
                    setSelectedLocation({lat: r.lat, lng: r.lon, address: r.display_name});
                    setFormData({...formData, name: r.display_name.split(',')[0]});
                    setShowAddModal(true); 
                    setSearchResults([]); 
                    setSearchQuery('');
                  }}
                >
                  {r.display_name}
                </div>
              ))}
            </div>
          )}
        </div>
        
        <MapContainer center={mapView.center} zoom={mapView.zoom} style={{height: '100%', width: '100%'}}>
          <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
          <MapController center={mapView.center} zoom={mapView.zoom} />
          {userLocation && (
            <>
              <Marker position={[userLocation.lat, userLocation.lng]} icon={userIcon} />
              <Circle 
                center={[userLocation.lat, userLocation.lng]} 
                radius={300} 
                pathOptions={{color:'#2196F3', fillOpacity:0.1}} 
              />
            </>
          )}
          {filteredPlaces.map(p => (
            <Marker key={p.id} position={[p.lat, p.lng]}>
              <Popup>
                <strong>{p.name}</strong><br/>
                {p.category} • {p.price}<br/>
                <small>{p.address}</small>
              </Popup>
            </Marker>
          ))}
        </MapContainer>
      </div>

      {/* Add/Edit Modal */}
      {showAddModal && (
        <div style={styles.modalOverlay} onClick={closeModal}>
          <div style={styles.modalContent} onClick={(e) => e.stopPropagation()}>
            <h3 style={styles.modalTitle}>{editingPlace ? '✏️ Edit Spot' : '✨ New Spot'}</h3>
            
            <input 
              style={styles.input} 
              placeholder="Place Name *" 
              value={formData.name} 
              onChange={e => setFormData({...formData, name: e.target.value})} 
            />
            
            <select 
              style={styles.input} 
              value={formData.category} 
              onChange={e => setFormData({...formData, category: e.target.value, cuisine: ''})}
            >
              <option value="">Category *</option>
              {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
            </select>

            {formData.category === 'Restaurant' && (
              <select 
                style={styles.input} 
                value={formData.cuisine} 
                onChange={e => setFormData({...formData, cuisine: e.target.value})}
              >
                <option value="">Cuisine</option>
                {CUISINES.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            )}

            <div style={styles.modalRow}>
              <select 
                style={{...styles.input, flex: 1, marginRight: '8px'}} 
                value={formData.price} 
                onChange={e => setFormData({...formData, price: e.target.value})}
              >
                <option value="">Price</option>
                {PRICE_RANGES.map(p => <option key={p} value={p}>{p}</option>)}
              </select>
              
              <select 
                style={{...styles.input, flex: 1}} 
                value={formData.type} 
                onChange={e => setFormData({...formData, type: e.target.value})}
              >
                {DATE_SPOT_TYPES.map(t => <option key={t.value} value={t.value}>{t.emoji} {t.label}</option>)}
              </select>
            </div>

            <textarea 
              style={{...styles.input, height: '80px', resize: 'vertical'}} 
              placeholder="Notes or memories..." 
              value={formData.notes} 
              onChange={e => setFormData({...formData, notes: e.target.value})} 
            />
            
            <label style={styles.checkboxLabel}>
              <input 
                type="checkbox" 
                checked={formData.isSurprise} 
                onChange={e => setFormData({...formData, isSurprise: e.target.checked})} 
                style={{marginRight: '8px'}}
              /> 
              Keep as Surprise for Partner 🎁
            </label>

            <div style={styles.modalButtons}>
              <button style={styles.saveBtn} onClick={handleSave}>
                {editingPlace ? 'Update' : 'Save'} Place
              </button>
              <button style={styles.cancelBtn} onClick={closeModal}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const styles = {
  appContainer: { 
    display: 'flex', 
    width: '100vw', 
    height: '100vh', 
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    flexDirection: window.innerWidth <= 768 ? 'column' : 'row'
  },
  
  // Mobile Header
  mobileHeader: {
    display: window.innerWidth <= 768 ? 'flex' : 'none',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '15px 20px',
    background: 'linear-gradient(135deg, #ff4b6e 0%, #ff7e9a 100%)',
    color: 'white',
    boxShadow: '0 2px 8px rgba(0,0,0,0.1)'
  },
  mobileTitle: {
    margin: 0,
    fontSize: '20px',
    fontWeight: 'bold'
  },
  mobileHeaderBtns: {
    display: 'flex',
    gap: '8px'
  },
  headerIconBtn: {
    background: 'rgba(255,255,255,0.2)',
    border: 'none',
    borderRadius: '50%',
    width: '40px',
    height: '40px',
    fontSize: '20px',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center'
  },

  // Mobile Toggle
  mobileToggle: {
    display: window.innerWidth <= 768 ? 'flex' : 'none',
    background: '#f8f8f8',
    borderBottom: '1px solid #e0e0e0',
    padding: '0'
  },
  toggleBtn: {
    flex: 1,
    padding: '15px',
    background: 'transparent',
    border: 'none',
    fontSize: '15px',
    fontWeight: '500',
    cursor: 'pointer',
    borderBottom: '3px solid transparent',
    transition: 'all 0.3s ease'
  },
  toggleBtnActive: {
    borderBottom: '3px solid #ff4b6e',
    color: '#ff4b6e',
    fontWeight: 'bold'
  },

  // Sidebar
  sidebar: { 
    width: window.innerWidth <= 768 ? '100%' : '400px',
    background: '#fff', 
    borderRight: window.innerWidth <= 768 ? 'none' : '1px solid #eee',
    display: 'flex', 
    flexDirection: 'column', 
    padding: window.innerWidth <= 768 ? '15px' : '20px',
    height: window.innerWidth <= 768 ? 'calc(100vh - 130px)' : '100vh',
    overflowY: 'auto'
  },
  
  searchAndFilters: {
    marginBottom: '15px'
  },
  mainSearch: { 
    width: '100%', 
    padding: '12px 15px', 
    borderRadius: '10px', 
    border: '1px solid #ddd', 
    marginBottom: '10px',
    fontSize: '15px',
    boxSizing: 'border-box'
  },
  filterToggleBtn: {
    width: '100%',
    padding: '10px',
    background: '#f5f5f5',
    border: '1px solid #e0e0e0',
    borderRadius: '8px',
    cursor: 'pointer',
    fontSize: '14px',
    fontWeight: '500',
    marginBottom: '10px'
  },
  filterPanel: {
    display: 'flex',
    flexDirection: 'column',
    gap: '10px',
    padding: '10px',
    background: '#fafafa',
    borderRadius: '8px',
    marginBottom: '10px'
  },
  select: { 
    padding: '10px', 
    borderRadius: '8px', 
    border: '1px solid #e0e0e0', 
    fontSize: '14px',
    background: 'white',
    cursor: 'pointer',
    boxSizing: 'border-box'
  },
  
  placeList: { 
    flex: 1, 
    overflowY: 'auto',
    paddingBottom: '20px'
  },
  emptyState: {
    textAlign: 'center',
    padding: '40px 20px',
    color: '#999'
  },
  card: { 
    padding: '15px', 
    background: '#fcfcfc', 
    border: '1px solid #f0f0f0', 
    borderRadius: '12px', 
    marginBottom: '12px', 
    cursor: 'pointer',
    transition: 'transform 0.2s ease, box-shadow 0.2s ease',
    ':hover': {
      transform: 'translateY(-2px)',
      boxShadow: '0 4px 12px rgba(0,0,0,0.1)'
    }
  },
  cardHeader: { 
    display: 'flex', 
    justifyContent: 'space-between', 
    alignItems: 'flex-start',
    marginBottom: '8px'
  },
  cardTitle: {
    fontWeight: 'bold',
    fontSize: '16px',
    flex: 1,
    marginRight: '10px'
  },
  cardSub: { 
    fontSize: '13px', 
    color: '#777', 
    marginBottom: '8px'
  },
  cardNotes: { 
    fontSize: '13px', 
    color: '#444', 
    fontStyle: 'italic', 
    padding: '8px', 
    background: '#f0f0f0', 
    borderRadius: '6px',
    marginBottom: '10px',
    lineHeight: '1.4'
  },
  cardActions: { 
    display: 'flex', 
    gap: '12px', 
    marginTop: '12px', 
    borderTop: '1px solid #eee', 
    paddingTop: '10px',
    flexWrap: 'wrap'
  },
  miniBtn: { 
    background: 'none', 
    border: 'none', 
    fontSize: '13px', 
    cursor: 'pointer', 
    padding: '4px 8px',
    color: '#555',
    fontWeight: '500',
    borderRadius: '4px',
    transition: 'background 0.2s ease'
  },
  
  // Map Area
  mapArea: { 
    flex: 1, 
    position: 'relative',
    height: window.innerWidth <= 768 ? 'calc(100vh - 130px)' : '100vh'
  },
  mapSearchContainer: { 
    position: 'absolute', 
    top: '15px', 
    left: '15px', 
    right: '15px',
    zIndex: 1000, 
    maxWidth: window.innerWidth <= 768 ? 'calc(100% - 30px)' : '350px'
  },
  mapSearchInput: { 
    width: '100%', 
    padding: '14px 18px', 
    borderRadius: '25px', 
    border: 'none', 
    boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
    fontSize: '15px',
    boxSizing: 'border-box'
  },
  dropdown: { 
    background: 'white', 
    borderRadius: '12px', 
    marginTop: '8px', 
    boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
    maxHeight: '300px',
    overflowY: 'auto'
  },
  dropdownItem: { 
    padding: '12px 15px', 
    borderBottom: '1px solid #f0f0f0', 
    cursor: 'pointer', 
    fontSize: '13px',
    transition: 'background 0.2s ease'
  },
  
  // Modal
  modalOverlay: { 
    position: 'fixed', 
    top: 0, 
    left: 0, 
    right: 0, 
    bottom: 0, 
    background: 'rgba(0,0,0,0.5)', 
    zIndex: 2000, 
    display: 'flex', 
    justifyContent: 'center', 
    alignItems: window.innerWidth <= 768 ? 'flex-end' : 'center',
    padding: window.innerWidth <= 768 ? '0' : '20px'
  },
  modalContent: { 
    background: 'white', 
    padding: window.innerWidth <= 768 ? '25px 20px 30px' : '30px', 
    borderRadius: window.innerWidth <= 768 ? '20px 20px 0 0' : '16px',
    width: window.innerWidth <= 768 ? '100%' : '400px',
    maxWidth: '100%',
    maxHeight: window.innerWidth <= 768 ? '85vh' : '90vh',
    overflowY: 'auto',
    boxShadow: '0 -4px 20px rgba(0,0,0,0.2)'
  },
  modalTitle: {margin: '0 0 20px 0',
fontSize: '20px',
fontWeight: 'bold'
},
input: {
width: '100%',
padding: '12px 15px',
marginBottom: '12px',
borderRadius: '8px',
border: '1px solid #ddd',
fontSize: '15px',
boxSizing: 'border-box'
},
modalRow: {
display: 'flex',
gap: '0',
marginBottom: '12px'
},
checkboxLabel: {
display: 'flex',
alignItems: 'center',
fontSize: '14px',
marginBottom: '20px',
cursor: 'pointer',
userSelect: 'none'
},
modalButtons: {
display: 'flex',
gap: '10px',
marginTop: '20px'
},
saveBtn: {
flex: 1,
padding: '14px',
background: 'linear-gradient(135deg, #ff4b6e 0%, #ff7e9a 100%)',
color: 'white',
border: 'none',
borderRadius: '10px',
fontWeight: 'bold',
fontSize: '15px',
cursor: 'pointer',
transition: 'transform 0.2s ease'
},
cancelBtn: {
flex: 1,
padding: '14px',
background: '#f0f0f0',
border: 'none',
borderRadius: '10px',
fontSize: '15px',
fontWeight: '500',
cursor: 'pointer',
transition: 'background 0.2s ease'
}
};
