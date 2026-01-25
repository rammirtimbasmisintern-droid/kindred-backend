/**
 * Cleans a user object before sending it as a response.
 * - Ensures `coverPhoto` is a string.
 * - Filters expired `myDay` stories.
 * - Removes the password.
 */
function cleanUserObject(user) {
    if (!user) {
        return null;
    }

    // Convert Mongoose doc to a plain object to allow modification
    const userObj = typeof user.toObject === 'function' ? user.toObject() : { ...user };

    // === FIX 1: Defensively make coverPhoto a string ===
    // If coverPhoto is an array (from old buggy code), take the last item.
    if (Array.isArray(userObj.coverPhoto)) {
        userObj.coverPhoto = userObj.coverPhoto.length > 0 ? userObj.coverPhoto[userObj.coverPhoto.length - 1] : null;
    }

    // === FIX 2: Filter expired My Day stories ===
    const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    if (userObj.myDay && userObj.myDay.length > 0) {
        userObj.myDay = userObj.myDay.filter(story => new Date(story.createdAt) > twentyFourHoursAgo);
    }
    
    // === FIX 3: Ensure password is never sent ===
    delete userObj.password;

    return userObj;
}

module.exports = { cleanUserObject };