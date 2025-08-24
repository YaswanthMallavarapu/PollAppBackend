const express = require("express");
const Poll = require("../models/Poll");
const { v4: uuidv4 } = require("uuid");

module.exports = (io) => {
  const router = express.Router();

  // ✅ Create a new poll
  router.post("/", async (req, res) => {
    try {
      const { question, options, expiry } = req.body;

      if (!question || question.trim().length === 0) {
        return res.status(400).json({ error: "Question is required" });
      }
      if (question.length > 120) {
        return res
          .status(400)
          .json({ error: "Question must be 120 characters or less" });
      }

      // Options parsing
      let parsedOptions = [];
      const delimiters = ["|", ",", ";", "/"];
      let hasDelimiters = false;

      for (const delimiter of delimiters) {
        if (question.includes(delimiter)) {
          hasDelimiters = true;
          parsedOptions = question
            .split(delimiter)
            .slice(1)
            .map((opt) => ({ text: opt.trim(), votes: 0 }))
            .filter((opt) => opt.text.length > 0);
          break;
        }
      }

      if (!hasDelimiters) {
        if (!options || options.length < 2 || options.length > 4) {
          return res
            .status(400)
            .json({ error: "You must provide between 2 and 4 options" });
        }
        parsedOptions = options.map((opt) => ({ text: opt.trim(), votes: 0 }));
      } else {
        if (parsedOptions.length < 2 || parsedOptions.length > 4) {
          return res
            .status(400)
            .json({ error: "Delimiters must create between 2 and 4 options" });
        }
      }

      // Expiry
      let expiryDate = new Date(Date.now() + 24 * 60 * 60 * 1000);
      if (expiry) {
        expiryDate = new Date(expiry);
        if (isNaN(expiryDate.getTime())) {
          return res.status(400).json({ error: "Invalid expiry date" });
        }
        if (expiryDate <= new Date()) {
          return res
            .status(400)
            .json({ error: "Expiry must be in the future" });
        }
      }

      // Save poll
      const shareId = uuidv4();
      const poll = new Poll({
        question: question.trim(),
        options: parsedOptions,
        expiry: expiryDate,
        shareId,
      });

      await poll.save();

      // 🔹 Broadcast new poll to all connected clients
      io.emit("pollCreated", {
        shareId: poll.shareId,
        question: poll.question,
        options: poll.options,
        expiry: poll.expiry,
      });

      res.status(201).json({
        message: "Poll created successfully",
        poll: {
          id: poll._id,
          shareId: poll.shareId,
          question: poll.question,
          options: poll.options,
          expiry: poll.expiry,
        },
      });
    } catch (error) {
      console.error("Error creating poll:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  // ✅ Get poll by share ID
  router.get("/:shareId", async (req, res) => {
    try {
      const { shareId } = req.params;
      const poll = await Poll.findOne({ shareId });

      if (!poll) return res.status(404).json({ error: "Poll not found" });

      if (new Date() > poll.expiry) {
        return res.status(410).json({
          error: "This poll has expired",
          poll: {
            question: poll.question,
            options: poll.options,
            totalVotes: poll.totalVotes,
            expired: true,
          },
        });
      }

      res.json({
        poll: {
          id: poll._id,
          shareId: poll.shareId,
          question: poll.question,
          options: poll.options,
          expiry: poll.expiry,
          totalVotes: poll.totalVotes,
        },
      });
    } catch (error) {
      console.error("Error fetching poll:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  // ✅ Vote on a poll
  router.post("/:shareId/vote", async (req, res) => {
    try {
      const { shareId } = req.params;
      const { optionIndex, voteToken } = req.body;

      const poll = await Poll.findOne({ shareId });
      if (!poll) return res.status(404).json({ error: "Poll not found" });
      if (new Date() > poll.expiry)
        return res.status(410).json({ error: "This poll has expired" });

      if (voteToken) {
        return res
          .status(400)
          .json({ error: "You have already voted on this poll" });
      }
      if (optionIndex < 0 || optionIndex >= poll.options.length) {
        return res.status(400).json({ error: "Invalid option" });
      }

      // Update vote count
      poll.options[optionIndex].votes += 1;
      poll.totalVotes += 1;
      await poll.save();

      // ✅ Insight
      let insight = "";
      if (poll.totalVotes >= 20) {
        const leading = poll.options.reduce((max, opt) =>
          opt.votes > max.votes ? opt : max
        );
        const percentage = ((leading.votes / poll.totalVotes) * 100).toFixed(1);
        insight = `Most people (${percentage}%) voted for "${leading.text}".`;
      }

      // 🔹 Broadcast updated poll to all clients
      io.emit("voteUpdated", {
        shareId: poll.shareId,
        options: poll.options,
        totalVotes: poll.totalVotes,
        insight,
      });

      // Issue vote token
      const newVoteToken = `vote_${shareId}_${Date.now()}_${Math.random()
        .toString(36)
        .substr(2, 9)}`;

      res.json({
        success: true,
        poll: {
          id: poll._id,
          question: poll.question,
          options: poll.options,
          expiry: poll.expiry,
          totalVotes: poll.totalVotes,
          shareId: poll.shareId,
          insight,
        },
        voteToken: newVoteToken,
      });
    } catch (error) {
      console.error("Error voting:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  return router;
};
