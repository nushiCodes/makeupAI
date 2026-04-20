const express = require('express');
const cors = require('cors');
const multer = require('multer');
const fs = require('fs');
const path = require('path');
const vision = require('@google-cloud/vision');

const app = express();
const PORT = 3001;

// Middleware
app.use(cors());
app.use(express.json());

const uploadDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir);
}
const upload = multer({ dest: 'uploads/' });

// Load Data
const harmfulIngredients = JSON.parse(fs.readFileSync(path.join(__dirname, 'harmful_ingredients.json'), 'utf8'));
const productDatabase = JSON.parse(fs.readFileSync(path.join(__dirname, 'product_database.json'), 'utf8'));

// Initialize Vision Client
const visionKeyPath = path.join(__dirname, 'vision-key.json');
let visionClient = null;
if (fs.existsSync(visionKeyPath)) {
  visionClient = new vision.ImageAnnotatorClient({ keyFilename: visionKeyPath });
  console.log("Google Cloud Vision client initialized from vision-key.json");
} else {
  console.warn("WARNING: vision-key.json not found. OCR will fall back to mock data.");
}

const cleanExtractedText = (rawText) => {
  if (!rawText) return [];
  
  // 1. Remove common headers
  let cleanText = rawText.replace(/(inactive )?ingredients?:/gi, '');
  
  // 2. Replace line breaks with spaces
  cleanText = cleanText.replace(/\r?\n|\r/g, ' ');
  
  // 3. Split by commas to get discrete ingredients
  const items = cleanText.split(',');
  
  return items
    .map(item => item.trim())
    .filter(item => item.length > 0 && item.length < 100) // basic validation
    .map(item => item.replace(/\.$/, '')); // Remove trailing periods
};

// Helper function to match ingredients against harmful list
const analyzeIngredients = (ingredientsArray) => {
  const result = ingredientsArray.map(ingredientName => {
    // Check if ingredient is in harmful list (case insensitive substring match / exact match preferred)
    const harmfulMatch = harmfulIngredients.find(
      hi => ingredientName.toLowerCase().includes(hi.name.toLowerCase())
    );

    if (harmfulMatch) {
      return {
        name: ingredientName,
        harmful: true,
        reason: harmfulMatch.reason
      };
    } else {
      return {
        name: ingredientName,
        harmful: false
      };
    }
  });

  const harmfulCount = result.filter(item => item.harmful).length;
  const safeCount = result.length - harmfulCount;
  // Calculate a basic safety score out of 100
  let safetyScore = 100;
  if (result.length > 0) {
    safetyScore = Math.max(0, Math.round((safeCount / result.length) * 100));
  } else {
    safetyScore = 0;
  }

  return { ingredients: result, safetyScore };
};

// API Endpoint
app.post('/api/analyze', upload.single('image'), async (req, res) => {
  const { analysisType } = req.body;
  const file = req.file;

  if (!file) {
    return res.status(400).json({ error: 'No image uploaded' });
  }

  try {
    let extractedIngredients = [];
    let detectedProduct = null;

    if (!visionClient) {
      throw new Error("Google Cloud Vision API is not configured. Please supply a valid vision-key.json.");
    }

    if (analysisType === 'frontProduct') {
      console.log("Detecting product front with Google Cloud Vision API...");
      const [result] = await visionClient.textDetection(file.path);
      const detections = result.textAnnotations;

      if (detections && detections.length > 0) {
        const fullText = detections[0].description.toLowerCase();
        const productNames = Object.keys(productDatabase);
        
        detectedProduct = productNames.find(name => fullText.includes(name.toLowerCase()));
        
        if (detectedProduct) {
          extractedIngredients = productDatabase[detectedProduct];
          console.log("Detected Product:", detectedProduct);
        } else {
          throw new Error("No known product identified from the image text.");
        }
      } else {
        throw new Error("No text found in the product image.");
      }
    } else {
      // OCR FLOW
      console.log("Analyzing ingredient list with Google Cloud Vision API...");
      const [result] = await visionClient.textDetection(file.path);
      const detections = result.textAnnotations;
      
      if (detections && detections.length > 0) {
        const fullText = detections[0].description;
        extractedIngredients = cleanExtractedText(fullText);
        console.log("Extracted items:", extractedIngredients);
      } else {
        throw new Error("No text found in the image via OCR.");
      }
    }

    const analysisResult = analyzeIngredients(extractedIngredients);

    res.json({
      detectedProduct,
      safetyScore: analysisResult.safetyScore,
      results: analysisResult.ingredients
    });
  } catch (error) {
    console.error("Error during analysis:", error);
    // Pass the actual error to the frontend
    res.status(500).json({ 
      error: error.message || 'Error processing image',
      details: error.details || null
    });
  } finally {
    // Cleanup uploaded file
    if (file && file.path && fs.existsSync(file.path)) {
      fs.unlinkSync(file.path);
    }
  }
});

app.listen(PORT, () => {
  console.log(`Backend server running on http://localhost:${PORT}`);
});
