let ioInstance = null;

const initSocket = (io) => {
  ioInstance = io;
};

const emitEvent = (eventName, payload, room = null) => {
  if (!ioInstance) return;
  if (room) {
    ioInstance.to(room).emit(eventName, payload);
  } else {
    ioInstance.emit(eventName, payload);
  }
};

const emitClusterEvent = (clusterId, eventName, payload) => {
  if (!ioInstance) return;
  if (clusterId) {
    ioInstance.to(`cluster:${clusterId}`).emit(eventName, payload);
  }
  ioInstance.to('role:super_admin').emit(eventName, payload);
};

module.exports = { initSocket, emitEvent, emitClusterEvent };
