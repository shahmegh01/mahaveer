const fs = require('fs');

async function testUploadWithFile() {
  const formData = new FormData();
  formData.append('name', 'Test Product File');
  formData.append('category', 'Test Category');
  formData.append('description', 'Test Desc');
  formData.append('gradient', 'from-blue to-red');
  formData.append('features', JSON.stringify(['F1']));
  formData.append('packs', JSON.stringify([{size: '1L'}]));
  
  fs.writeFileSync('dummy.jpg', 'fake image data');
  const fileBlob = new Blob([fs.readFileSync('dummy.jpg')], { type: 'image/jpeg' });
  formData.append('imageFile', fileBlob, 'dummy.jpg');
  
  try {
    const res = await fetch('http://localhost:5000/api/products', {
      method: 'POST',
      headers: {
        'Authorization': 'Bearer admin-secret-token-123'
      },
      body: formData
    });
    const text = await res.text();
    console.log("STATUS:", res.status);
    console.log("RESPONSE:", text);
  } catch (err) {
    console.error("FETCH ERROR:", err);
  } finally {
    fs.unlinkSync('dummy.jpg');
  }
}

testUploadWithFile();
