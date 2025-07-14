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
  //console.log("Authorization Header:", authHeader);

  if (!authHeader) {
   // console.log("No authorization header found!");
    return res.status(401).send({ message: 'unauthorized access' });
  }

  const token = authHeader.split(' ')[1];

  jwt.verify(token, process.env.JWT_SECRET, (err, decoded) => {
    if (err) {
     // console.log("Token verification failed:", err.message);
      return res.status(403).send({ message: 'forbidden access' });
    }

    req.decoded = decoded;
    
    // console.log("Token verified successfully:", decoded);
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
    const allPetsCollection = db.collection('allPets'); //  collection here
    const adoptCollection = db.collection('adoptionRequests');
    const donationCampaigns = db.collection('donationCampaigns');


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
////////////////////////////////////////////////////////////////////
/*app.post('/jwt', (req, res) => {
  const user = req.body;

  const token = jwt.sign(user, process.env.JWT_SECRET, {
    expiresIn: '7d', // Token validety
  });

  res.send({ token });
});*/

app.post('/jwt', async (req, res) => {
  const { email } = req.body;

  const user = await usersCollection.findOne({ email });

  if (!user) {
    return res.status(404).send({ message: 'User not found' });
  }

  const token = jwt.sign(
    { email: user.email, role: user.role || 'user' },
    process.env.JWT_SECRET,
    { expiresIn: '7d' }
  );

  res.send({ token });
});

//////////////

const verifyAdmin = async (req, res, next) => {
  const email = req.decoded.email;
  const user = await usersCollection.findOne({ email });

  if (user?.role !== 'admin') {
    return res.status(403).send({ message: 'forbidden - admin only' });
  }

  next();
};





///////////////////////////////////////////////////////////////////


    //  Get All Pets categorypage.jsx
    app.get('/preview-pets',  async (req, res) => {
      try {
        const allPets = await allPetsCollection.find().toArray();
        res.send(allPets);
      } catch (error) {
       // console.error('Error fetching pets:', error);
        res.status(500).send({ message: 'Server error' });
      }
    });

    //  Get Pets by Category (optional)
    app.get('/pets',  async (req, res) => {
      try {
        const category = req.query.category;
        const result = await allPetsCollection.find({ category }).toArray();
        res.send(result);
      } catch (error) {
       // console.error('Error fetching pets:', error);
        res.status(500).send({ message: 'Failed to fetch pets by category' });
      }
    });

    //  Get Pet by ID (Fixed)
    app.get('/preview-pets/:id',  async (req, res) => {
      const id = req.params.id;
    //  console.log('Requested Pet ID:', id);

      let query;
      try {
        query = { _id: new ObjectId(id) };
      } catch (err) {
      //  console.error('Invalid ObjectId:', err);
        return res.status(400).send({ message: 'Invalid ID format' });
      }

      try {
        const pet = await allPetsCollection.findOne(query);
     //   console.log('Found Pet:', pet);

        if (!pet) {
          return res.status(404).send({ message: 'Pet not found' });
        }

        res.send(pet);
      } catch (err) {
      //  console.error('Error fetching pet:', err);
        res.status(500).send({ message: 'Server error' });
      }
    });

    //  then paste the POST /adopt route here...
    app.post('/adopt', async (req, res) => {
      const adoptionData = req.body;

      //if (!adoptionData.petId || !adoptionData.userAdoptRequestEmail || !adoptionData.phone || !adoptionData.address) {
       // return res.status(400).send({ success: false, message: 'Missing required fields' });
      //}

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
   // console.error("Error fetching donation campaigns:", error);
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
   // console.error('Stripe error:', error);
    res.status(500).send({ error: 'Payment initiation failed' });
  }
});

//saving donation data
app.post('/donation-campaigns/:id/donate',  async (req, res) => {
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
   // console.error('Donation save failed:', error);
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

        const result = await allPetsCollection.insertOne(petData);
        res.send({ success: true, insertedId: result.insertedId });
      } catch (error) {
        res.status(500).send({ success: false, message: 'Failed to add pet' });
      }
    });

    //My added pets page get data
    app.get('/api/my-pets', verifyToken, async (req, res) => {
  const email = req.query.email;
  const result = await allPetsCollection.find({ userEmail: email }).toArray();
  res.send(result);
});

  // My added pets page delete data with token
app.delete('/api/pets/:id', verifyToken, async (req, res) => {
  const id = req.params.id;
  try {
    const result = await allPetsCollection.deleteOne({ _id: new ObjectId(id) });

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
      const result = await allPetsCollection.updateOne(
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

  //updatepage get api for pet
  app.get('/api/pets/:id', verifyToken, async (req, res) => {
  const id = req.params.id;

  try {
    const pet = await allPetsCollection.findOne({ _id: new ObjectId(id) });

    if (!pet) {
      return res.status(404).send({ message: 'Pet not found' });
    }

    res.send(pet);
  } catch (error) {
  //  console.error("Error fetching pet:", error);
    res.status(500).send({ message: 'Error fetching pet data' });
  }
});

//updatepage put api for pet
app.put('/api/pets/:id', verifyToken, async (req, res) => {
  const id = req.params.id;
  const updatedPet = req.body;

  try {
    const result = await allPetsCollection.updateOne(
      { _id: new ObjectId(id) },
      {
        $set: updatedPet,
      }
    );
    res.send(result);
  } catch (err) {
    res.status(500).send({ message: 'Failed to update pet' });
  }
});





// Create Donation Campaign page post
app.post("/api/donation-campaigns", verifyToken, async (req, res) => {
  try {
    const donationData = {
      ...req.body,
      maxDonation: parseFloat(req.body.maxAmount),
      lastDate: new Date(req.body.lastDate),
      createdAt: new Date(),
      donors: [],
    };

    const campaignsCollection = client.db('petwebsite').collection('donationCampaigns');
    const result = await campaignsCollection.insertOne(donationData);

    res.send({ insertedId: result.insertedId });
  } catch (error) {
    res.status(500).send({ error: "Internal Server Error" });
  }
});


//////////////////////My Donation Campaigns Page////////////////////////////

//  Get all donations by logged-in user
app.get('/api/my-campaigns', verifyToken, async (req, res) => {
      try {
        const email = req.query.email;
        if (!email) {
          return res.status(400).send({ error: 'Email query parameter is missing' });
        }

        const result = await donationCampaigns
          .find({ userEmail: email })
          .sort({ createdAt: -1 })
          .toArray();

        res.send(result);
      } catch (error) {
        console.error('Error in /api/my-campaigns:', error);
        res.status(500).send({ error: 'Internal Server Error' });
      }
    });

// Get all donations for pause/unpaused
    app.patch('/api/donationStatus/:id', verifyToken, async (req, res) => {
  const id = req.params.id;
  const { donate } = req.body;

  try {
    const result = await donationCampaigns.updateOne(
      { _id: new ObjectId(id) },
      { $set: { donate } }
    );
    res.send(result);
  } catch (error) {
    res.status(500).send({ error: 'Failed to update donation status' });
  }
});

//My Donation Campaigns pager view donator button api
app.get('/api/donators/:campaignId', verifyToken, async (req, res) => {
  const campaignId = req.params.campaignId;
  const donations = await donationCampaigns
    .find({ campaignId: campaignId })
    .toArray();
  res.send(donations);
});

//My Donation Campaigns pager edit EditDonation
app.patch('/api/donation-campaigns/:id', verifyToken, async (req, res) => {
  const { id } = req.params;
  const updatedData = req.body;
  try {
    const result = await donationCampaigns.updateOne(
      { _id: new ObjectId(id) },
      { $set: updatedData }
    );
    res.send({ success: true, modifiedCount: result.modifiedCount });
  } catch (error) {
    res.status(500).send({ success: false, message: error.message });
  }
});

//My Donation Campaigns pager edit EditDonation
app.get('/api/donation-campaigns/:id', verifyToken, async (req, res) => {
  try {
    const id = req.params.id;
    const campaign = await donationCampaigns.findOne({ _id: new ObjectId(id) });

    if (!campaign) {
      return res.status(404).send({ message: 'Campaign not found' });
    }

    res.send(campaign);
  } catch (error) {
    res.status(500).send({ error: 'Server error', details: error.message });
  }
});


////////////////////////My Donation Campaigns Page/////////////////////////

///////////////////////MyDonations.jsx Page/////////////////////////////
app.patch('/api/donation-campaigns/:id/refund', verifyToken, async (req, res) => {
  const { id } = req.params;
  const { email } = req.body;

  try {
    const campaign = await donationCampaigns.findOne({ _id: new ObjectId(id) });
    if (!campaign) return res.status(404).send({ message: "Campaign not found" });

    const donorToRemove = campaign.donors.find(d => d.email === email);
    if (!donorToRemove) return res.send({ modifiedCount: 0 });

    const updatedDonors = campaign.donors.filter(d => d.email !== email);
    const updatedAmount = campaign.donatedAmount - donorToRemove.amount;

    const result = await donationCampaigns.updateOne(
      { _id: new ObjectId(id) },
      {
        $set: {
          donors: updatedDonors,
          donatedAmount: updatedAmount
        }
      }
    );

    res.send(result);
  } catch (err) {
    res.status(500).send({ message: "Refund failed", error: err.message });
  }
});

// get
app.get('/api/donation-campaigns', verifyToken, async (req, res) => {
  try {
    const campaigns = await donationCampaigns.find().toArray();
    res.send(campaigns);
  } catch (err) {
    res.status(500).send({ message: "Failed to fetch campaigns", error: err.message });
  }
});

///////////////////////MyDonations.jsx Page/////////////////////////////



//////////////AdoptionRequest///////////////////

//  GET requests for the logged-in user who posted the pet
  app.get("/api/adoption-requests", verifyToken, async (req, res) => {
    const { email } = req.query;

    if (!email) {
      return res.status(400).send({ error: 'Missing email query param' });
    }

    try {
      const requests = await adoptCollection
        .find({ userPostEmai: email })
        .toArray();

      res.send(requests);
    } catch (err) {
      console.error('Failed to fetch adoption requests:', err);
      res.status(500).send({ error: 'Internal Server Error' });
    }
  });

  //  PATCH to accept or reject a request
  app.patch("/api/adoption-requests/:id", verifyToken, async (req, res) => {
    const { id } = req.params;
    const { status } = req.body;

    if (!['accepted', 'rejected'].includes(status)) {
      return res.status(400).send({ error: 'Invalid status value' });
    }

    try {
      const result = await adoptCollection.updateOne(
        { _id: new ObjectId(id) },
        { $set: { status } }
      );

      res.send(result);
    } catch (err) {
      console.error('Failed to update adoption request:', err);
      res.status(500).send({ error: 'Failed to update request status' });
    }
  });

/////////////AdoptionRequest///////////////////

////////////////////////////////////// This Backend For Admin //////////////////////////////////////////


//////////////////////////////////// This Backend For Admin //////////////////////////////////////////

// all user get AdminUsersPage
app.get('/api/users/all-users', verifyToken, verifyAdmin,  async (req, res) => {
  const users = await usersCollection.find({}, { projection: { password: 0 } }).toArray();
  res.json(users);
});

app.patch('/api/users/make-admin/:id', verifyToken, verifyAdmin,   async (req, res) => {
  const { id } = req.params;
  const result = await usersCollection.updateOne(
    { _id: new ObjectId(id) }, 
    { $set: { role: 'admin' } }
  );
  res.json(result);
});

///////////////////////////////
//  Get All Pets
app.get('/admin/pets', verifyToken, verifyAdmin, async (req, res) => {
  try {
    const pets = await allPetsCollection.find().toArray();
    res.send(pets);
  } catch (err) {
    res.status(500).send({ message: 'Failed to fetch all pets' });
  }
});

// Delete Any Pet
app.delete('/admin/pets/:id', verifyToken, verifyAdmin, async (req, res) => {
  const id = req.params.id;
  try {
    const result = await allPetsCollection.deleteOne({ _id: new ObjectId(id) });
    res.send(result);
  } catch (err) {
    res.status(500).send({ message: 'Failed to delete pet' });
  }
});

//  Update Pet Status (Adopted/Not Adopted)
app.patch('/admin/pets/:id/status', verifyToken, verifyAdmin, async (req, res) => {
  const id = req.params.id;
  const { adopted } = req.body;

  try {
    const result = await allPetsCollection.updateOne(
      { _id: new ObjectId(id) },
      { $set: { adopted } }
    );
    res.send(result);
  } catch (err) {
    res.status(500).send({ message: 'Failed to update pet status' });
  }
});

/////////////////////////////////////////////////////////////////////////////

//admin donation campaigns page
app.get('/api/admindonation-campaigns', verifyToken, verifyAdmin, async (req, res) => {
  const result = await donationCampaigns.find().toArray();
  res.send(result);
});


//admin donation campaigns page
app.patch('/api/admindonation-campaigns/:id', verifyToken, verifyAdmin, async (req, res) => {
  const { id } = req.params;
  const updateData = req.body;

  const result = await donationCampaigns.updateOne(
    { _id: new ObjectId(id) },
    { $set: updateData }
  );

  res.send(result);
});

//admin donation campaigns page
app.delete('/api/donation-campaigns/:id', verifyToken, verifyAdmin, async (req, res) => {
  const { id } = req.params;

  const result = await donationCampaigns.deleteOne({ _id: new ObjectId(id) });
  res.send(result);
});

//admin donation campaigns page for pause unpause
app.patch('/api/admindonationStatus/:id', verifyToken, verifyAdmin, async (req, res) => {
  const { id } = req.params;
  const { donate } = req.body;

  const result = await donationCampaigns.updateOne(
    { _id: new ObjectId(id) },
    { $set: { donate: donate } }
  );

  res.send(result);
});

//EditAdminDonation page
app.get('/api/admindonation-campaigns/:id', verifyToken, verifyAdmin, async (req, res) => {
  const { id } = req.params;
  try {
    const result = await donationCampaigns.findOne({ _id: new ObjectId(id) });
    if (!result) {
      return res.status(404).send({ message: "Campaign not found" });
    }
    res.send(result);
  } catch (error) {
    res.status(500).send({ message: "Error fetching campaign", error });
  }
});

//EditAdminDonation page
app.patch('/api/admindonation-campaigns/:id', verifyToken, verifyAdmin, async (req, res) => {
  const { id } = req.params;
  const updatedData = req.body;

  try {
    const result = await donationCampaigns.updateOne(
      { _id: new ObjectId(id) },
      { $set: updatedData }
    );
    res.send(result);
  } catch (error) {
    res.status(500).send({ message: "Update failed", error });
  }
});




////////////////////////////////////////////////////////////////////////////////////////////////////////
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
