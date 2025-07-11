const express = require('express');
const cors = require('cors');
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');
require('dotenv').config();
const jwt = require('jsonwebtoken');

const app = express();
const port = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());


//  verifyToken middleware
const verifyToken = (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader) {
    return res.status(401).send({ message: 'unauthorized access' });
  }

  const token = authHeader.split(' ')[1];

  jwt.verify(token, process.env.JWT_SECRET, (err, decoded) => {
    if (err) {
      return res.status(403).send({ message: 'forbidden access' });
    }

    req.decoded = decoded;
    next();
  });
};



// MongoDB URI
const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@cluster0.ksr6jjz.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0`;

const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
});

// Main function
async function run() {
  try {
    await client.connect();

    const db = client.db('petwebsite');
    const usersCollection = db.collection('users');
    const petsCollection = db.collection('allPets'); //  collection here
    const adoptCollection = db.collection('adoptionRequests');

    //  Default route
    app.get('/', (req, res) => {
      res.send('PetAdopt Server is Running');
    });

    //  Create User
    app.post('/users', async (req, res) => {
      const email = req.body.email;
      const userExists = await usersCollection.findOne({ email });

      if (userExists) {
        return res
          .status(200)
          .send({ message: 'User already exists', inserted: false });
      }

      const user = req.body;
      const result = await usersCollection.insertOne(user);
      res.send(result);
    });

    //JWT Token generate API route
    const jwt = require('jsonwebtoken');

app.post('/jwt', (req, res) => {
  const user = req.body;

  const token = jwt.sign(user, process.env.JWT_SECRET, {
    expiresIn: '7d', // Token validety
  });

  res.send({ token });
});





    //  Get All Pets
    app.get('/preview-pets', async (req, res) => {
      try {
        const allPets = await petsCollection.find().toArray();
        res.send(allPets);
      } catch (error) {
        console.error('Error fetching pets:', error);
        res.status(500).send({ message: 'Server error' });
      }
    });

    //  Get Pets by Category (optional)
    app.get('/pets', async (req, res) => {
      try {
        const category = req.query.category;
        const result = await petsCollection.find({ category }).toArray();
        res.send(result);
      } catch (error) {
        console.error('Error fetching pets:', error);
        res.status(500).send({ message: 'Failed to fetch pets by category' });
      }
    });

    //  Get Pet by ID (Fixed)
    app.get('/preview-pets/:id', async (req, res) => {
      const id = req.params.id;
      console.log('Requested Pet ID:', id);

      let query;
      try {
        query = { _id: new ObjectId(id) };
      } catch (err) {
        console.error('Invalid ObjectId:', err);
        return res.status(400).send({ message: 'Invalid ID format' });
      }

      try {
        const pet = await petsCollection.findOne(query);
        console.log('Found Pet:', pet);

        if (!pet) {
          return res.status(404).send({ message: 'Pet not found' });
        }

        res.send(pet);
      } catch (err) {
        console.error('Error fetching pet:', err);
        res.status(500).send({ message: 'Server error' });
      }
    });

    //  then paste the POST /adopt route here...
    app.post('/adopt', async (req, res) => {
      const adoptionData = req.body;

      if (!adoptionData.petId || !adoptionData.userEmail || !adoptionData.phone || !adoptionData.address) {
        return res.status(400).send({ success: false, message: 'Missing required fields' });
      }

      const result = await adoptCollection.insertOne(adoptionData);
      res.send({ success: true, insertedId: result.insertedId });
    });


    //donation-campaigns get data
  app.get('/donation-campaigns',  async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 9;
    const skip = parseInt(req.query.skip) || 0;

    const campaignsCollection = client.db('petwebsite').collection('donationCampaigns');

    const campaigns = await campaignsCollection
      .find({})
      .sort({ createdAt: -1 }) 
      .skip(skip)
      //.limit(limit)
      .toArray();

    res.send(campaigns);
  } catch (error) {
    console.error("Error fetching donation campaigns:", error);
    res.status(500).send({ message: 'Server error' });
  }
});

// DonationDetails get data
app.get('/donation-campaigns/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const campaign = await db.collection('donationCampaigns').findOne({ _id: new ObjectId(id) }); 
    if (!campaign) return res.status(404).send({ message: 'Not found' });
    res.send(campaign);
  } catch (err) {
    res.status(500).send({ message: 'Server error' });
  }
});


//Donation Post
const stripe = require('stripe')(process.env.PAYMENT_GATEWAY_KEY);

app.post('/create-payment-intent',  async (req, res) => {
  const { amount } = req.body;

  try {
    const paymentIntent = await stripe.paymentIntents.create({
      amount: amount * 100, // USD -> cents
      currency: 'usd',
      payment_method_types: ['card'],
    });

    res.send({ clientSecret: paymentIntent.client_secret });
  } catch (error) {
    console.error('Stripe error:', error);
    res.status(500).send({ error: 'Payment initiation failed' });
  }
});

//saving donation data
app.post('/donation-campaigns/:id/donate', verifyToken, async (req, res) => {
  const campaignId = req.params.id;
  const donation = req.body;

  const campaignsCollection = client.db('petwebsite').collection('donationCampaigns');

  try {
    const result = await campaignsCollection.updateOne(
      { _id: new ObjectId(campaignId) },
      {
        $push: { donors: donation },
        $inc: { donatedAmount: donation.amount }
      }
    );

    res.send({ success: true, result });
  } catch (error) {
    console.error('Donation save failed:', error);
    res.status(500).send({ success: false, error: 'Failed to save donation' });
  }
});

//  backend route for role fetch
app.get('/users/role/:email', verifyToken, async (req, res) => {
  const email = req.params.email;
  const user = await usersCollection.findOne({ email: email });

  if (user) {
    res.send({ role: user.role });
  } else {
    res.send({ role: 'user' });
  }
});


 // Add Pet Route
    app.post('/api/pets', verifyToken, async (req, res) => {
      try {
        const petData = req.body;
        petData.adopted = false;
        petData.createdAt = new Date();

        const result = await petsCollection.insertOne(petData);
        res.send({ success: true, insertedId: result.insertedId });
      } catch (error) {
        res.status(500).send({ success: false, message: 'Failed to add pet' });
      }
    });

    //My added pets page get data
    app.get('/api/my-pets', verifyToken, async (req, res) => {
  const email = req.query.email;
  const result = await petsCollection.find({ userEmail: email }).toArray();
  res.send(result);
});

  // My added pets page delete data with token
app.delete('/api/pets/:id', verifyToken, async (req, res) => {
  const id = req.params.id;
  try {
    const result = await petsCollection.deleteOne({ _id: new ObjectId(id) });

    if (result.deletedCount === 0) {
      return res.status(404).send({ message: 'Pet not found' });
    }

    res.send(result);
  } catch (error) {
    res.status(500).send({ message: 'Delete failed' });
  }
});


// My added pets page mark Adopted Mark data with token
app.patch('/pets/adopt/:id', verifyToken, async (req, res) => {
    const id = req.params.id;
    try {
      const result = await petsCollection.updateOne(
        { _id: new ObjectId(id) },   
        { $set: { adopted: true } }
      );

      if (result.modifiedCount > 0) {
        res.send({ success: true, message: "Pet marked as adopted" });
      } else {
        res.status(404).send({ success: false, message: "Pet not found" });
      }
    } catch (error) {
      res.status(500).send({ success: false, message: "Failed to update adoption status" });
    }
  });

  //updatepage get api
  app.get('/api/pets/:id', verifyToken, async (req, res) => {
  const id = req.params.id;

  try {
    const pet = await petsCollection.findOne({ _id: new ObjectId(id) });

    if (!pet) {
      return res.status(404).send({ message: 'Pet not found' });
    }

    res.send(pet);
  } catch (error) {
    console.error("Error fetching pet:", error);
    res.status(500).send({ message: 'Error fetching pet data' });
  }
});

//updatepage put api
app.put('/api/pets/:id', verifyToken, async (req, res) => {
  const id = req.params.id;
  const updatedPet = req.body;

  try {
    const result = await petsCollection.updateOne(
      { _id: new ObjectId(id) },
      { $set: updatedPet }
    );

    res.send(result); // include modifiedCount, acknowledged
  } catch (err) {
    res.status(500).send({ message: 'Failed to update pet' });
  }
});







/////////////////////////////
    console.log(' MongoDB connected successfully!');
  } catch (error) {
    console.error(' MongoDB connection error:', error);
  }
}
run().catch(console.dir);

// Server listen
app.listen(port, () => {
  console.log(` Server running on http://localhost:${port}`);
});
