const fs = require('fs');

async function testUpload() {
  const formData = new FormData();
  formData.append('name', 'Test Product');
  formData.append('category', 'Test Category');
  formData.append('description', 'Test Desc');
  formData.append('gradient', 'from-blue to-red');
  formData.append('features', JSON.stringify(['F1']));
  formData.append('packs', JSON.stringify([{size: '1L'}]));
  
  // Note: Node's native fetch and FormData (Node 18+) might handle files differently 
  // than browser FormData, but let's just try sending strings first.
  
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
  }
}

testUpload();
