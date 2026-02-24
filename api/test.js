// test.js
async function test() {
  try {
    const res = await fetch('http://localhost:4000/api/courses');
    const data = await res.json();
    console.log('Success!', data);
  } catch (error) {
    console.error('Error:', error);
  }
}

test();