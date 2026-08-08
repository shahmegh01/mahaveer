const cloudinary = require('cloudinary').v2;
require('dotenv').config();

console.log("Current System Time:", new Date().toISOString());

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET
});

cloudinary.uploader.upload('https://cloudinary-res.cloudinary.com/image/upload/cloudinary_logo.png', function(error, result) {
  if (error) {
    console.log("Cloudinary Error:", JSON.stringify(error, null, 2));
  } else {
    console.log("Cloudinary Success! URL:", result.secure_url);
  }
});
