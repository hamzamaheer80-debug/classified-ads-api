const { Schema, model } = require('mongoose');
const Id = Schema.Types.ObjectId;
const str = { type: String, required: true, trim: true };
const opts = { timestamps: true };

const user = new Schema({
  name: str,
  email: { ...str, unique: true, lowercase: true },
  password: { type: String, required: true, select: false },
  phone: String,
  city: String,
  role: { type: String, enum: ['user', 'admin'], default: 'user' },
  favorites: { type: [{ type: Id, ref: 'Ad' }], select: false },
}, opts);
user.set('toJSON', { transform: (_, r) => { delete r.password; delete r.favorites; return r; } });

const category = new Schema({ name: str, parent: { type: Id, ref: 'Category', default: null } }, opts);
category.index({ name: 1, parent: 1 }, { unique: true });

const ad = new Schema({
  title: str,
  description: str,
  price: { type: Number, required: true, min: 0 },
  location: str,
  images: [String],
  category: { type: Id, ref: 'Category', required: true },
  seller: { type: Id, ref: 'User', required: true },
}, opts);

module.exports = { User: model('User', user), Category: model('Category', category), Ad: model('Ad', ad) };
