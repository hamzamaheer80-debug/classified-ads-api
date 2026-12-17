require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');

const app = express();
app.use(require('helmet')(), require('cors')(), express.json({ limit: '100kb' }));
app.use((req, res, next) => { req.body ??= {}; next(); });

app.get('/', (req, res) => res.json({ success: true, message: 'Classified Ads API is running' }));
for (const name of ['auth', 'users', 'categories', 'ads', 'favorites'])
  app.use(`/api/${name}`, require(`./routes/${name}`));
app.use((req, res) => res.status(404).json({ success: false, message: 'Route not found' }));
app.use(require('./middleware/error'));

if (!process.env.MONGO_URI || !process.env.JWT_SECRET) throw new Error('Set MONGO_URI and JWT_SECRET');
mongoose.connect(process.env.MONGO_URI)
  .then(() => {
    const port = process.env.PORT || 5000;
    app.listen(port, () => console.log(`Server running on port ${port}`));
  })
  .catch((err) => { console.error(err.message); process.exit(1); });
