const crypto = require('crypto');
require('dotenv').config();

async function testUpload() {
  try {
    // Get real world time from a reliable server header
    const timeRes = await fetch('https://api.github.com');
    const serverDateStr = timeRes.headers.get('date');
    const realTimeMs = new Date(serverDateStr).getTime();
    const timestamp = Math.round(realTimeMs / 1000);
    
    console.log("Real timestamp:", timestamp);

    const api_key = process.env.CLOUDINARY_API_KEY;
    const api_secret = process.env.CLOUDINARY_API_SECRET;
    const cloud_name = process.env.CLOUDINARY_CLOUD_NAME;

    // Generate signature
    const signatureString = `folder=mayur-products&timestamp=${timestamp}${api_secret}`;
    const signature = crypto.createHash('sha1').update(signatureString).digest('hex');

    const formData = new FormData();
    formData.append('file', 'https://cloudinary-res.cloudinary.com/image/upload/cloudinary_logo.png');
    formData.append('api_key', api_key);
    formData.append('timestamp', timestamp);
    formData.append('signature', signature);
    formData.append('folder', 'mayur-products');

    const res = await fetch(`https://api.cloudinary.com/v1_1/${cloud_name}/image/upload`, {
      method: 'POST',
      body: formData
    });
    const data = await res.json();
    console.log("Status:", res.status);
    console.log("Response:", data);
  } catch (err) {
    console.error(err);
  }
}

testUpload();
