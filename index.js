require("dotenv").config();
const express = require("express");
const cors = require("cors");
const { rateLimit } = require("express-rate-limit");
const { MongoClient, ServerApiVersion, ObjectId } = require("mongodb");
const { requireMember, requireAdmin } = require("./auth");
const {
  BadRequest,
  text,
  emailAddress,
  wholeNumber,
  imageUrl,
  pastDay,
} = require("./validate");

const app = express();
const port = process.env.PORT || 5000;

// One proxy (the host) in front, so rate limits see the visitor's own address
app.set("trust proxy", 1);

// middleware
// Only the Firebase-hosted website may call the API from a browser. The Vite
// dev server is added for local work only: Vercel sets VERCEL=1 and
// NODE_ENV=production on every deployment, so it is never allowed there.
const isLocalDevelopment =
  !process.env.VERCEL && process.env.NODE_ENV !== "production";
const allowedOrigins = [
  "https://abs-mania.web.app",
  "https://abs-mania.firebaseapp.com",
  ...(isLocalDevelopment ? ["http://localhost:5173"] : []),
];
app.use(cors({ origin: allowedOrigins }));
app.use(express.json());

const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@cluster0.odqhq4i.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0`;

// Create a MongoClient with a MongoClientOptions object to set the Stable API version
const client = new MongoClient(uri, {
  serverSelectionTimeoutMS: 10000,
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
});

const db = client.db("absManiaDb");
const usersCollection = db.collection("users");
const workOutsCollection = db.collection("workOuts");
const trainersCollection = db.collection("trainers");
const recipesCollection = db.collection("recipes");
const productsCollection = db.collection("products");
const cartsCollection = db.collection("carts");
const blogsCollection = db.collection("blogs");
const foodDataCollection = db.collection("foodData");
const testimonialsCollection = db.collection("testimonials");
const contactsCollection = db.collection("contacts");
const newsletterCollection = db.collection("newsletter");
const activitiesCollection = db.collection("activities");

// Express 4 doesn't catch rejected promises; pass them to the error handler
const wrap = (handler) => (req, res, next) =>
  handler(req, res, next).catch(next);

const listAll = (collection) =>
  wrap(async (req, res) => {
    res.send(await collection.find().toArray());
  });

const getOne = (collection) =>
  wrap(async (req, res) => {
    const item = await collection.findOne({ _id: new ObjectId(req.params.id) });
    if (!item) return res.status(404).send({ message: "Not found" });
    res.send(item);
  });

// Forms anyone can send without logging in
const publicFormLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many messages. Please try again in 15 minutes." },
});

// A malformed id would make `new ObjectId(id)` throw
app.param("id", (req, res, next, id) => {
  if (!/^[0-9a-f]{24}$/i.test(id)) {
    return res.status(404).send({ message: "Not found" });
  }
  next();
});

app.get("/", (req, res) => {
  res.send("server is running");
});

// ============== users ====================
app.post(
  "/users",
  requireMember,
  wrap(async (req, res) => {
    const { email } = req.member;
    const user = {
      name: text(req.body.name, "Name", { max: 100, required: false }),
      email,
      image: imageUrl(req.body.image),
    };
    const existingUser = await usersCollection.findOne({ email });
    if (existingUser) {
      return res.send({ message: "user already exists", insertedId: null });
    }
    res.send(await usersCollection.insertOne(user));
  })
);

app.get("/users", requireAdmin, listAll(usersCollection));

// ============== public content ====================
app.get("/workOuts", listAll(workOutsCollection));
app.get("/workOut/:id", getOne(workOutsCollection));
app.get("/blogs", listAll(blogsCollection));
app.get("/blog/:id", getOne(blogsCollection));
app.get("/testimonials", listAll(testimonialsCollection));
app.get("/trainers", listAll(trainersCollection));
app.get("/recipes", listAll(recipesCollection));
app.get("/products", listAll(productsCollection));
app.get("/product/:id", getOne(productsCollection));
app.get("/food/:id", getOne(foodDataCollection));
app.get(
  "/foodData",
  wrap(async (req, res) => {
    const { category } = req.query;
    const query = typeof category === "string" && category ? { category } : {};
    res.send(await foodDataCollection.find(query).toArray());
  })
);

// ============== admin only ====================
app.post(
  "/workOuts",
  requireAdmin,
  wrap(async (req, res) => {
    const list = (value, label) => {
      if (value === undefined) return [];
      if (!Array.isArray(value)) throw new BadRequest(`${label} must be a list`);
      return value;
    };
    const result = await workOutsCollection.insertOne({
      name: text(req.body.name, "Name", { max: 100 }),
      image: imageUrl(req.body.image),
      description: text(req.body.description, "Description", { max: 5000 }),
      duration: text(req.body.duration, "Duration", { max: 50 }),
      safetyGuidelines: text(req.body.safetyGuidelines, "Safety guidelines", {
        max: 1000,
      }),
      benefits: list(req.body.benefits, "Benefits"),
      equipments: list(req.body.equipments, "Equipments"),
      faqs: list(req.body.faqs, "FAQs"),
      instructors: list(req.body.instructors, "Instructors"),
      subPrograms: list(req.body.subPrograms, "Sub programs"),
    });
    res.send(result);
  })
);

app.post(
  "/testimonials",
  requireAdmin,
  wrap(async (req, res) => {
    const result = await testimonialsCollection.insertOne({
      name: text(req.body.name, "Name", { max: 100 }),
      img: imageUrl(req.body.img),
      profession: text(req.body.profession, "Profession", { max: 100 }),
      rate: wholeNumber(req.body.rate, "Rating", 1, 5),
      review: text(req.body.review, "Review", { max: 2000 }),
    });
    res.send(result);
  })
);

app.get("/contact-us", requireAdmin, listAll(contactsCollection));
app.get("/newsletter", requireAdmin, listAll(newsletterCollection));

// ============== contact form and newsletter ====================
app.post(
  "/contact-us",
  publicFormLimit,
  wrap(async (req, res) => {
    const result = await contactsCollection.insertOne({
      name: text(req.body.name, "Name", { max: 100 }),
      phone: text(req.body.phone, "Phone", { max: 40, required: false }),
      email: emailAddress(req.body.email),
      message: text(req.body.message, "Message", { max: 5000 }),
      createdAt: new Date(),
    });
    res.send(result);
  })
);

app.post(
  "/newsletter",
  publicFormLimit,
  wrap(async (req, res) => {
    const email = emailAddress(req.body.email);
    const existing = await newsletterCollection.findOne({ email });
    if (existing) {
      return res.send({ message: "already subscribed", insertedId: null });
    }
    res.send(
      await newsletterCollection.insertOne({ email, createdAt: new Date() })
    );
  })
);

// ============== member's own cart ====================
app.get(
  "/carts",
  requireMember,
  wrap(async (req, res) => {
    const { email } = req.member;
    res.send(await cartsCollection.find({ email }).toArray());
  })
);

app.post(
  "/carts",
  requireMember,
  wrap(async (req, res) => {
    const id = text(req.body.productId, "Product", { max: 24 });
    const product = ObjectId.isValid(id)
      ? await productsCollection.findOne({ _id: new ObjectId(id) })
      : null;
    if (!product) return res.status(404).send({ message: "Product not found" });
    if (!product.available) {
      return res.status(409).send({ message: "This product is out of stock" });
    }
    // Name and price come from the catalogue, never from the browser
    const result = await cartsCollection.insertOne({
      productId: product._id.toString(),
      name: product.name,
      image: product.image,
      price: product.price,
      email: req.member.email,
    });
    res.send(result);
  })
);

app.delete(
  "/carts/:id",
  requireMember,
  wrap(async (req, res) => {
    const query = { _id: new ObjectId(req.params.id), email: req.member.email };
    const result = await cartsCollection.deleteOne(query);
    if (!result.deletedCount) {
      return res.status(404).send({ message: "Cart item not found" });
    }
    res.send(result);
  })
);

// ============== member's own workout log ====================
app.get(
  "/activities",
  requireMember,
  wrap(async (req, res) => {
    const { email } = req.member;
    res.send(await activitiesCollection.find({ email }).toArray());
  })
);

app.post(
  "/activities",
  requireMember,
  wrap(async (req, res) => {
    const result = await activitiesCollection.insertOne({
      email: req.member.email,
      program: text(req.body.program, "Program", { max: 100 }),
      date: pastDay(req.body.date),
      minutes: wholeNumber(req.body.minutes, "Minutes", 1, 600),
      createdAt: new Date(),
    });
    res.send(result);
  })
);

app.delete(
  "/activities/:id",
  requireMember,
  wrap(async (req, res) => {
    const query = { _id: new ObjectId(req.params.id), email: req.member.email };
    const result = await activitiesCollection.deleteOne(query);
    if (!result.deletedCount) {
      return res.status(404).send({ message: "Workout not found" });
    }
    res.send(result);
  })
);

// ============== products by category ====================
// Keep these two last: "/:category" matches any single-segment path, so
// every route registered after it would be unreachable.
app.get(
  "/:category",
  wrap(async (req, res) => {
    const { category } = req.params;
    const result = await productsCollection.find({ category }).toArray();
    if (!result.length) {
      return res
        .status(404)
        .send({ message: "No products found in the specified category" });
    }
    res.send(result);
  })
);

app.get(
  "/:category/:id",
  wrap(async (req, res) => {
    const { category, id } = req.params;
    const result = await productsCollection.findOne({
      _id: new ObjectId(id),
      category,
    });
    if (!result) {
      return res
        .status(404)
        .send({ message: "Product not found in the specified category" });
    }
    res.send(result);
  })
);

app.use((req, res) => {
  res.status(404).send({ message: "Not found" });
});

// Four arguments mark this as Express's error handler
// eslint-disable-next-line no-unused-vars
app.use((error, req, res, next) => {
  const status = error.status || 500;
  if (status >= 500) console.error(`${req.method} ${req.path} failed:`, error);
  res.status(status).send({
    message:
      error instanceof BadRequest
        ? error.message
        : status < 500
        ? "The request could not be read"
        : "Internal Server Error",
  });
});

// `npm start` runs this file directly and listens on a port; on Vercel,
// api/index.js imports the app and Vercel handles the requests itself.
if (require.main === module) {
  app.listen(port, () => {
    console.log(`server is running on port ${port}`);
  });
}

module.exports = app;

// The driver also reconnects by itself; this only reports the state at startup
client
  .db("admin")
  .command({ ping: 1 })
  .then(() => console.log("Connected to MongoDB ✅"))
  .catch((error) => console.error("Could not reach MongoDB:", error.message));
