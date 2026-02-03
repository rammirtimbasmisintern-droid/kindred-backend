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

    const userObj = typeof user.toObject === 'function' ? user.toObject() : { ...user };

    if (Array.isArray(userObj.coverPhoto)) {
        userObj.coverPhoto = userObj.coverPhoto.length > 0 ? userObj.coverPhoto[userObj.coverPhoto.length - 1] : null;
    }

    const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    if (userObj.myDay && userObj.myDay.length > 0) {
        userObj.myDay = userObj.myDay.filter(story => new Date(story.createdAt) > twentyFourHoursAgo);
    }
    
    delete userObj.password;

    return userObj;
}

module.exports = { cleanUserObject };