// Disposable local preview. No account or key survives this process.
const { randomBytes }=require('node:crypto')
process.env.PORT='3045'
process.env.DB=':memory:'
process.env.TEST_WORKER='0'
process.env.TEST_MOBILE='1'
process.env.CAFE_OWNER_KEY=randomBytes(32).toString('base64url')
require('./server.js')
console.log('Temporary demo only · use made-up details. Stop with Ctrl+C.')
console.log('Owner page http://127.0.0.1:3045/owner')
console.log('Disposable demo key:',process.env.CAFE_OWNER_KEY)
