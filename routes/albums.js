const express = require("express");
const router = express.Router();
const admin = require("firebase-admin"); // Ensure firebase-admin is initialized in your main server file
const Album = require("../models/Album");
const Image = require("../models/Image");
const User = require("../models/User");

// @route   POST /api/albums
// @desc    Create a new album
router.post("/", async (req, res) => {
  const { name, userId } = req.body;

  try {
    const user = await User.findById(userId);
    if (!user || !user.partnerId) {
      return res.status(404).json({ error: "User or partner not found." });
    }

    const partnershipId = [userId, user.partnerId.toString()].sort().join("_");

    const newAlbum = new Album({
      name,
      partnershipId,
      createdBy: userId,
    });

    const album = await newAlbum.save();
    res.status(201).json(album);
  } catch (err) {
    console.error("Error creating album:", err);
    res.status(500).send("Server Error");
  }
});

// @route   GET /api/albums/:userId
// @desc    Get all shared albums for a user
router.get("/:userId", async (req, res) => {
  try {
    const user = await User.findById(req.params.userId);
    if (!user || !user.partnerId) {
      return res.status(404).json({ error: "User or partner not found." });
    }

    const partnershipId = [req.params.userId, user.partnerId.toString()]
      .sort()
      .join("_");

    const albums = await Album.find({ partnershipId }).sort({ createdAt: -1 });
    res.json(albums);
  } catch (err) {
    console.error("Error fetching albums:", err);
    res.status(500).send("Server Error");
  }
});

// @route   POST /api/albums/:albumId/images
// @desc    Add a new image's metadata to an album
// ... existing code ...

// @route   POST /api/albums/:albumId/images
// @desc    Add a new image's metadata to an album
router.post('/:albumId/images', async (req, res) => {
    const { imageUrl, userId, dateTaken, location } = req.body;
    const { albumId } = req.params;

    if (!imageUrl || !userId) {
        return res.status(400).json({ error: 'Image URL and user ID are required.' });
    }

    try {
        const user = await User.findById(userId);
        if (!user) {
            return res.status(404).json({ error: 'User not found.' });
        }

        const newImage = new Image({
            albumId,
            uploadedBy: {
                _id: user._id,
                name: user.name
            },
            imageUrl,
            dateTaken,
            location
        });

        const image = await newImage.save();
        
        // As a bonus, let's set the album's cover photo if it doesn't have one
        await Album.updateOne(
            { _id: albumId, coverPhotoUrl: null },
            { $set: { coverPhotoUrl: imageUrl } }
        );

        res.status(201).json(image);
    } catch (err) {
        console.error('Error adding image to album:', err);
        res.status(500).send('Server Error');
    }
});

// ... existing code ...

// @route   GET /api/albums/:albumId/images
// @desc    Get all images for a specific album
router.get("/:albumId/images", async (req, res) => {
  try {
    const images = await Image.find({ albumId: req.params.albumId }).sort({
      createdAt: -1,
    });
    res.json(images);
  } catch (err) {
    console.error("Error fetching images:", err);
    res.status(500).send("Server Error");
  }
});

// @route   DELETE /api/albums
// @desc    Delete albums and their associated images
router.delete("/", async (req, res) => {
  const { albumIds } = req.body;

  if (!albumIds || !Array.isArray(albumIds) || albumIds.length === 0) {
    return res
      .status(400)
      .json({ error: "Album IDs must be provided as a non-empty array." });
  }

  try {
    const bucket = admin.storage().bucket();
    const imagesToDelete = await Image.find({ albumId: { $in: albumIds } });

    const firebaseDeletionPromises = imagesToDelete.map((image) => {
      try {
        const encodedFilePath = image.imageUrl.split("/o/")[1].split("?")[0];
        const filePath = decodeURIComponent(encodedFilePath);
        return bucket.file(filePath).delete();
      } catch (error) {
        console.error(
          `Failed to parse or delete file for URL: ${image.imageUrl}`,
          error,
        );
        return Promise.resolve();
      }
    });

    await Promise.all(firebaseDeletionPromises);
    await Image.deleteMany({ albumId: { $in: albumIds } });
    await Album.deleteMany({ _id: { $in: albumIds } });

    res
      .status(200)
      .json({ message: "Albums and associated images deleted successfully." });
  } catch (err) {
    console.error("Error deleting albums:", err);
    res.status(500).send("Server Error");
  }
});

// @route   DELETE /api/albums/:albumId/images
// @desc    Delete specific images from an album
router.delete("/:albumId/images", async (req, res) => {
  const { imageIds } = req.body;
  const { albumId } = req.params;

  if (!imageIds || !Array.isArray(imageIds) || imageIds.length === 0) {
    return res
      .status(400)
      .json({ error: "Image IDs must be provided as a non-empty array." });
  }

  try {
    const bucket = admin.storage().bucket();
    const imagesToDelete = await Image.find({
      _id: { $in: imageIds },
      albumId: albumId,
    });
    const album = await Album.findById(albumId);

    if (imagesToDelete.length === 0) {
      return res
        .status(404)
        .json({ message: "No matching images found to delete." });
    }

    // Check if the cover photo is being deleted
    const deletedImageUrls = imagesToDelete.map((img) => img.imageUrl);
    if (album && deletedImageUrls.includes(album.coverPhotoUrl)) {
      // Find the most recent remaining image to set as the new cover
      const newCoverImage = await Image.findOne({
        albumId: albumId,
        _id: { $nin: imageIds }, // Find an image NOT in the deleted list
      }).sort({ createdAt: -1 });

      // Update the album's cover photo URL
      album.coverPhotoUrl = newCoverImage ? newCoverImage.imageUrl : null;
      await album.save();
    }

    // Delete files from Firebase Storage
    const deletionPromises = imagesToDelete.map((image) => {
      try {
        const encodedFilePath = image.imageUrl.split("/o/")[1].split("?")[0];
        const filePath = decodeURIComponent(encodedFilePath);
        return bucket.file(filePath).delete();
      } catch (error) {
        console.error(
          `Failed to parse or delete file for URL: ${image.imageUrl}`,
          error,
        );
        return Promise.resolve(); // Don't let one failure stop the process
      }
    });

    await Promise.all(deletionPromises);

    // Delete image documents from MongoDB
    await Image.deleteMany({ _id: { $in: imageIds } });

    res.status(200).json({ message: "Images deleted successfully." });
  } catch (err) {
    console.error("Error deleting images:", err);
    res.status(500).send("Server Error");
  }
});

router.get("/details/:albumId", async (req, res) => {
  try {
    const album = await Album.findById(req.params.albumId);
    if (!album) {
      return res.status(404).json({ error: "Album not found." });
    }
    res.json(album);
  } catch (err) {
    console.error("Error fetching album details:", err);
    res.status(500).send("Server Error");
  }
});

module.exports = router;
