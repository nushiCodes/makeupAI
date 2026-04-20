import React, { useState } from 'react';
import axios from 'axios';
import { UploadCloud, Ban } from 'lucide-react';
import './App.css';
import './index.css';

function App() {
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [analysisType, setAnalysisType] = useState('frontProduct'); // 'frontProduct' or 'ingredientList'
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  const handleFileChange = (e) => {
    const selectedFile = e.target.files[0];
    if (selectedFile) {
      setFile(selectedFile);
      setPreview(URL.createObjectURL(selectedFile));
      setResult(null);
      setError(null);
    }
  };

  const handleAnalyze = async () => {
    if (!file) return;

    setLoading(true);
    setError(null);
    const formData = new FormData();
    formData.append('image', file);
    formData.append('analysisType', analysisType);

    try {
      const response = await axios.post('http://localhost:3001/api/analyze', formData);
      setResult(response.data);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to analyze the image. Make sure the backend is running.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="app-container">
      <header className="header">
        <h1>Skincare Safety Analyzer</h1>
        <p>Know what's in your products. Upload an image to detect harmful ingredients.</p>
      </header>

      <main className="main-content">
        <div className="upload-container glass-panel">
          
          <div className="analysis-type-selector">
            <button 
              className={`type-btn ${analysisType === 'frontProduct' ? 'active' : ''}`}
              onClick={() => setAnalysisType('frontProduct')}
            >
              Product Front Image
            </button>
            <button 
              className={`type-btn ${analysisType === 'ingredientList' ? 'active' : ''}`}
              onClick={() => setAnalysisType('ingredientList')}
            >
              Ingredient List Image
            </button>
          </div>

          <div className="drop-zone">
            <input 
              type="file" 
              className="file-input" 
              accept="image/*" 
              onChange={handleFileChange}
            />
            {preview ? (
              <img src={preview} alt="Preview" className="image-preview" />
            ) : (
              <>
                <UploadCloud size={48} className="upload-icon" />
                <p>Click or drag image here to upload</p>
                <p style={{fontSize: '0.8rem', color: 'var(--text-secondary)'}}>
                  {analysisType === 'frontProduct' 
                    ? 'Upload the front of the product showing its name' 
                    : 'Upload a clear picture of the ingredient list'}
                </p>
              </>
            )}
          </div>

          <button 
            className="analyze-btn"
            disabled={!file || loading}
            onClick={handleAnalyze}
          >
            {loading ? <span className="loading-spinner"></span> : 'Analyze Safety'}
          </button>
          
          {error && <div style={{color: 'var(--accent-red)', textAlign: 'center'}}>{error}</div>}
        </div>

        {result && (
          <div className="results-container">
            <div className="safety-score-card glass-panel">
              <h2 style={{marginBottom: '20px'}}>Analysis Results</h2>
              
              {result.detectedProduct && (
                <p className="detected-product">
                  Detected Product: <strong>{result.detectedProduct}</strong>
                </p>
              )}

              <div className={`score-circle ${result.safetyScore < 60 ? 'bad' : ''}`}>
                {result.safetyScore}
              </div>
              <p style={{color: 'var(--text-secondary)'}}>Safety Score / 100</p>
            </div>

            {result.results.filter(ing => ing.harmful).length > 0 ? (
              <div className="ingredients-grid">
                {result.results.filter(ing => ing.harmful).map((ing, idx) => (
                  <div key={idx} className="ingredient-card harmful">
                    <h3>
                      {ing.name} <Ban size={18} style={{marginLeft: 'auto'}} />
                    </h3>
                    <p className="harm-reason">{ing.reason}</p>
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ textAlign: 'center', padding: '2rem', backgroundColor: 'rgba(34, 197, 94, 0.1)', borderRadius: '12px', border: '1px solid var(--accent-green)', marginTop: '2rem' }}>
                <h3 style={{ color: 'var(--accent-green)', marginBottom: '0.5rem' }}>✅ All Clear!</h3>
                <p>No harmful ingredients were detected in this image.</p>
              </div>
            )}
            
          </div>
        )}
      </main>
    </div>
  );
}

export default App;
